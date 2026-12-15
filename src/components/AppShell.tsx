import React, { useState, useEffect, useCallback } from 'react';
import { Menu, X, LogOut, Bell, KeyRound, ChevronDown } from 'lucide-react';
import kcuUniversityLogo from '@/assets/images/kcu-university-logo.png';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth, type SessionPayload } from '../contexts/AuthContext';
import { PASSWORD_POLICY_SUMMARY, passwordPolicyProblem } from '@/lib/password-policy';
import { LabelWithInfo } from '@/components/ui/label-with-info';
import { notificationService, type Notification } from '@/services/notification.service';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import api from '@/lib/api';
import { toast } from 'sonner';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { buildSidebar, folderIdForPath, type SidebarItem } from '@/lib/sidebar-nav';
import { formatRoleLabel } from '@/lib/role-labels';
import { NAV_MENU_DOC } from '@/lib/nav-permissions';

function navTarget(path: string): { pathname: string; search: string } {
  const [pathname, query = ''] = path.split('?');
  return { pathname, search: query ? `?${query}` : '' };
}

function navItemMatches(path: string, pathname: string, search: string): boolean {
  const target = navTarget(path);
  if (pathname !== target.pathname && !pathname.startsWith(`${target.pathname}/`)) return false;
  if (!target.search) return true;
  return search === target.search;
}

/** Titles for pages opened from a notification and not in any menu. */
const LINK_ONLY_TITLES: Record<string, string> = {
  '/exit-tasks': 'Handover for people leaving',
};

function getHeaderTitle(pathname: string, search: string, items: SidebarItem[]): string {
  for (const item of items) {
    if (item.type === 'single') {
      if (navItemMatches(item.path, pathname, search)) {
        return item.label;
      }
    } else {
      for (const c of item.children) {
        if (pathname === c.path || pathname.startsWith(`${c.path}/`)) {
          return c.label;
        }
      }
    }
  }
  // Pages reached from links rather than the menu (e.g. Leave Approvals for supervisors).
  return LINK_ONLY_TITLES[pathname] ?? NAV_MENU_DOC.find((p) => p.path === pathname)?.label ?? 'Dashboard';
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, applySession } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [openNavFolders, setOpenNavFolders] = useState<Record<string, boolean>>({});

  const setNavFolderOpen = (id: string, open: boolean) => {
    setOpenNavFolders(prev => ({ ...prev, [id]: open }));
  };

  const toggleSidebar = () => setSidebarOpen(!sidebarOpen);



  const fetchUnreadCount = useCallback(async () => {
    try {
      const count = await notificationService.getUnreadCount();
      setUnreadCount(count);
    } catch {
      setUnreadCount(0);
    }
  }, []);

  useEffect(() => {
    fetchUnreadCount();
  }, [fetchUnreadCount]);

  const fetchNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try {
      const res = await notificationService.getNotifications({ limit: 20, offset: 0 });
      setNotifications(res.data);
      setUnreadCount(res.unreadCount);
    } catch {
      setNotifications([]);
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  const handleNotificationClick = async (n: Notification) => {
    if (!n.readAt) {
      try {
        await notificationService.markAsRead(n.id);
        setNotifications(prev => prev.map(x => x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x));
        setUnreadCount(prev => Math.max(0, prev - 1));
      } catch {
        // ignore
      }
    }
    if (n.link) navigate(n.link);
    setNotificationsOpen(false);
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications(prev => prev.map(n => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match');
      return;
    }
    const policyProblem = passwordPolicyProblem(newPassword);
    if (policyProblem) {
      toast.error(policyProblem);
      return;
    }
    setChangingPassword(true);
    try {
      const session = await api.post<SessionPayload>('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      applySession(session);
      toast.success('Password changed. Other devices have been signed out.');
      setChangePasswordOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err?.message ?? 'Failed to change password');
    } finally {
      setChangingPassword(false);
    }
  };

  const userPermissions = user?.permissions || [];
  const filteredNavItems = buildSidebar(userPermissions);
  const activeFolderId = folderIdForPath(filteredNavItems, location.pathname);
  const accountTypeLabel = formatRoleLabel(user?.role || 'Staff');
  const displayName = user?.name?.trim() || user?.email || 'User';
  const avatarInitial = (displayName.charAt(0) || 'U').toUpperCase();
  const headerPageTitle = getHeaderTitle(location.pathname, location.search, filteredNavItems);

  const renderNavLinks = (onNavigate?: () => void) =>
    filteredNavItems.map(item => {
      if (item.type === 'single') {
        const isActive = navItemMatches(item.path, location.pathname, location.search);
              return (
                <li key={item.path}>
                  <Link 
                    to={item.path} 
              onClick={onNavigate}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-md transition-colors ${
                      isActive 
                        ? 'bg-primary/10 text-primary font-medium' 
                        : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    }`}
                  >
                    <item.icon size={20} />
                    {item.label}
            </Link>
          </li>
        );
      }
      const folderActive = item.children.some(
        c => location.pathname === c.path || location.pathname.startsWith(`${c.path}/`)
      );
      const folderOpen = openNavFolders[item.id] ?? item.id === activeFolderId;
      return (
        <li key={item.id}>
          <Collapsible open={folderOpen} onOpenChange={open => setNavFolderOpen(item.id, open)}>
            <CollapsibleTrigger
              className={`flex w-full items-center justify-between gap-2 rounded-md px-3 py-2.5 text-left transition-colors hover:bg-gray-50 ${
                folderActive ? 'text-primary font-medium' : 'text-gray-600'
              }`}
            >
              <span className="flex items-center gap-3">
                <item.icon size={20} />
                {item.label}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 transition-transform ${folderOpen ? 'rotate-180' : ''}`}
              />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ul className="ml-2 border-l border-gray-200 py-1 pl-2 space-y-0.5">
                {item.children.map(child => {
                  const childActive =
                    location.pathname === child.path ||
                    location.pathname.startsWith(`${child.path}/`);
                  return (
                    <li key={child.path}>
                      <Link
                        to={child.path}
                        onClick={onNavigate}
                        className={`flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors ${
                          childActive
                            ? 'bg-primary/10 text-primary font-medium'
                            : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                        }`}
                      >
                        <child.icon size={18} className="shrink-0 opacity-90" />
                        {child.label}
                  </Link>
                </li>
              );
            })}
          </ul>
            </CollapsibleContent>
          </Collapsible>
        </li>
      );
    });

  return (
    <div className="flex h-screen bg-gray-50 text-gray-900 font-sans">
      {/* Sidebar for Desktop */}
      <aside className="hidden md:flex flex-col w-64 bg-white border-r border-gray-200">
        <div className="p-6 border-b border-gray-100 flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center">
            <img
              src={kcuUniversityLogo}
              alt=""
              className="max-h-full max-w-full object-contain drop-shadow-sm"
            />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight text-primary">KCU ERP System</h1>
            <p className="text-xs text-gray-500">Enterprise resource planning</p>
          </div>
        </div>
        
        <nav className="flex-1 overflow-y-auto py-4">
          <ul className="space-y-1 px-3">{renderNavLinks()}</ul>
        </nav>

        <div className="p-4 border-t border-gray-100 space-y-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
              {avatarInitial}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{displayName}</p>
              <p className="text-xs text-gray-500 truncate">{accountTypeLabel}</p>
            </div>
          </div>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-md transition-colors"
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside className={`fixed inset-y-0 left-0 w-64 bg-white z-50 transform transition-transform duration-200 md:hidden ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-4 border-b border-gray-100 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center">
              <img
                src={kcuUniversityLogo}
                alt=""
                className="max-h-full max-w-full object-contain drop-shadow-sm"
              />
            </div>
            <span className="font-bold text-lg text-primary">KCU ERP System</span>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="text-gray-500">
            <X size={24} />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 px-3">
          <ul className="space-y-1">{renderNavLinks(() => setSidebarOpen(false))}</ul>
        </nav>
        <div className="p-4 border-t border-gray-100 space-y-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
              {avatarInitial}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-900 truncate">{displayName}</p>
              <p className="text-xs text-gray-500 truncate">{accountTypeLabel}</p>
            </div>
          </div>
          <button
            onClick={() => {
              logout();
              navigate('/login');
              setSidebarOpen(false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 rounded-md transition-colors"
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header */}
        <header className="bg-white border-b border-gray-200 h-16 flex items-center justify-between px-4 sm:px-6">
          <div className="flex items-center">
            <button 
              onClick={toggleSidebar}
              className="md:hidden mr-4 text-gray-600 hover:text-gray-900"
            >
              <Menu size={24} />
            </button>
            <h2 className="text-xl font-semibold text-gray-800 hidden sm:block">{headerPageTitle}</h2>
          </div>

          <div className="flex items-center gap-2">
            <DropdownMenu open={notificationsOpen} onOpenChange={(open) => { setNotificationsOpen(open); if (open) fetchNotifications(); }}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="relative rounded-full">
                  <Bell className="h-5 w-5 text-gray-600" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-medium text-white">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 max-h-[min(24rem,70vh)] overflow-hidden flex flex-col">
                <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100">
                  <span className="font-semibold text-sm text-gray-900">Notifications</span>
                  {unreadCount > 0 && (
                    <button type="button" onClick={handleMarkAllRead} className="text-xs text-primary hover:underline">
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="overflow-y-auto flex-1">
                  {notificationsLoading ? (
                    <div className="flex items-center justify-center py-8 text-gray-500 text-sm">Loading...</div>
                  ) : notifications.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-6 text-gray-500 text-sm px-4">
                      <Bell className="h-8 w-8 mb-2 opacity-50" />
                      No new notifications
                    </div>
                  ) : (
                    <ul className="py-1">
                      {notifications.map((n) => (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => handleNotificationClick(n)}
                            className={`w-full text-left px-3 py-2.5 hover:bg-gray-50 border-b border-gray-50 last:border-0 transition-colors ${!n.readAt ? 'bg-primary/5' : ''}`}
                          >
                            <p className="font-medium text-sm text-gray-900 truncate">{n.title}</p>
                            <p className="text-xs text-gray-500 line-clamp-2 mt-0.5">{n.message}</p>
                            <p className="text-xs text-gray-400 mt-1">{new Date(n.createdAt).toLocaleDateString()}</p>
                          </button>
                        </li>
                      ))}
                    </ul>
              )}
            </div>
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full">
                  <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                    {avatarInitial}
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-2 py-2 border-b border-gray-100">
                  <p className="text-sm font-medium text-gray-900 truncate">{displayName}</p>
                  <p className="text-xs text-gray-500">{accountTypeLabel}</p>
                </div>
                <DropdownMenuItem onClick={() => { setChangePasswordOpen(true); }}>
                  <KeyRound className="mr-2 h-4 w-4" />
                  Change password
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                  className="text-red-600 focus:text-red-600"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-4 lg:p-5 bg-gray-50/50">
          <div
            className={
              location.pathname === '/timetable-builder'
                ? 'w-full max-w-[1920px] mx-auto'
                : 'max-w-[1600px] mx-auto'
            }
          >
            {children}
          </div>
        </main>
      </div>

      <Dialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen}>
        <DialogContent className="w-[95vw] max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>Enter your current password and choose a new password.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="currentPassword">Current password</Label>
              <Input
                id="currentPassword"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>
            <div className="space-y-2">
              <LabelWithInfo htmlFor="newPassword" info={PASSWORD_POLICY_SUMMARY}>
                New password
              </LabelWithInfo>
              <Input
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm new password</Label>
              <Input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                autoComplete="new-password"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setChangePasswordOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={changingPassword} className="bg-[#015F2B] hover:bg-[#014022]">
                {changingPassword ? 'Changing…' : 'Change password'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <AppShellInner>
      {children}
    </AppShellInner>
  );
}
