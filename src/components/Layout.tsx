import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom';
import { UserProfile } from '../types';
import { logout } from '../lib/firebase';
import { 
  LayoutDashboard, 
  CalendarCheck, 
  GraduationCap, 
  FileText, 
  LogOut,
  User as UserIcon,
  Menu,
  X,
  BookOpen
} from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

interface LayoutProps {
  profile: UserProfile | null;
}

export default function Layout({ profile }: LayoutProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Classrooms', path: '/classrooms', icon: BookOpen },
    { name: 'Attendance', path: '/attendance', icon: CalendarCheck, roles: ['teacher', 'admin'] },
    { name: 'Exams & Scores', path: '/exams', icon: GraduationCap },
    { name: 'Question Papers', path: '/papers', icon: FileText },
  ].filter(item => !item.roles || item.roles.includes(profile?.role || ''));

  return (
    <div className="flex h-screen bg-neutral-50 overflow-hidden">
      {/* Sidebar for desktop */}
      <aside className="hidden md:flex md:flex-col w-72 bg-white border-r border-neutral-200">
        <div className="p-8">
          <h1 className="text-2xl font-bold text-primary flex items-center gap-3 tracking-tighter">
            <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center text-white shadow-lg shadow-primary/20">
              <GraduationCap className="w-6 h-6" />
            </div>
            EduSync
          </h1>
        </div>
        
        <nav className="flex-1 px-6 space-y-1.5">
          <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mb-4 px-4 font-mono">Main Menu</p>
          {navItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-all duration-200",
                location.pathname === item.path
                  ? "bg-primary text-white shadow-lg shadow-primary/20 translate-x-1"
                  : "text-neutral-500 hover:bg-neutral-50 hover:text-neutral-900"
              )}
            >
              <item.icon className={cn("w-5 h-5", location.pathname === item.path ? "text-white" : "text-neutral-400")} />
              {item.name}
            </Link>
          ))}
        </nav>

        <div className="p-6 border-t border-neutral-100 bg-neutral-50/50">
          <div className="flex items-center gap-3 px-2 py-3 mb-4">
            <Avatar className="w-11 h-11 border-2 border-white shadow-sm">
              <AvatarFallback className="bg-primary text-white font-bold">
                {profile?.name?.charAt(0) || 'U'}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-neutral-900 truncate">{profile?.name}</p>
              <p className="text-[10px] text-neutral-500 uppercase font-mono tracking-tighter">{profile?.role}</p>
            </div>
          </div>
          <Button 
            variant="ghost" 
            className="w-full justify-start text-neutral-500 hover:text-destructive hover:bg-destructive/5 rounded-xl transition-all"
            onClick={handleLogout}
          >
            <LogOut className="w-5 h-5 mr-3" />
            <span className="font-medium">Sign Out</span>
          </Button>
        </div>
      </aside>

      {/* Mobile Header */}
      <div className="flex flex-col flex-1 overflow-hidden">
        <header className="md:hidden flex items-center justify-between p-4 bg-white border-b border-neutral-200">
          <h1 className="text-xl font-bold text-primary flex items-center gap-2">
            <GraduationCap className="w-6 h-6" />
            EduSync
          </h1>
          <Button variant="ghost" size="icon" onClick={() => setIsMobileMenuOpen(true)}>
            <Menu className="w-6 h-6" />
          </Button>
        </header>

        {/* Mobile Menu Overlay */}
        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-50 bg-black/50 md:hidden">
            <div className="absolute right-0 top-0 bottom-0 w-64 bg-white shadow-xl flex flex-col">
              <div className="p-4 flex justify-end">
                <Button variant="ghost" size="icon" onClick={() => setIsMobileMenuOpen(false)}>
                  <X className="w-6 h-6" />
                </Button>
              </div>
              <nav className="flex-1 px-4 space-y-1">
                {navItems.map((item) => (
                  <Link
                    key={item.path}
                    to={item.path}
                    className={cn(
                      "flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
                      location.pathname === item.path
                        ? "bg-primary/10 text-primary"
                        : "text-neutral-600 hover:bg-neutral-100"
                    )}
                    onClick={() => setIsMobileMenuOpen(false)}
                  >
                    <item.icon className="w-5 h-5" />
                    {item.name}
                  </Link>
                ))}
              </nav>
              <div className="p-4 border-t border-neutral-200">
                <Button 
                  variant="ghost" 
                  className="w-full justify-start text-neutral-600"
                  onClick={handleLogout}
                >
                  <LogOut className="w-5 h-5 mr-3" />
                  Logout
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 overflow-y-auto p-6 md:p-10 bg-[#fbfbfb]">
          <div className="w-full max-w-[1600px] mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
