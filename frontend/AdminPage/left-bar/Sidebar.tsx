import React, { useState, useCallback, useRef, useEffect } from 'react';
import SidebarItem from './SidebarItem';
import {
  CubeTransparentIcon,
  Squares2X2Icon,
  UsersIcon,
  Cog6ToothIcon,
  ArrowRightOnRectangleIcon,
  BookOpenIcon,
  PuzzlePieceIcon,
  QuestionMarkCircleIcon,
  ClipboardDocumentListIcon,
  UserCircleIcon,
  ArrowLeftIcon,
  EnvelopeIcon,
} from './icons';
import { useNavigate } from 'react-router-dom';
import { ref, onValue } from 'firebase/database';
import { realtimeDb } from '../../shared/firebase-config';
import { signOut } from 'firebase/auth';
import { auth } from '../../shared/firebase-config';

export interface IconProps {
  className?: string;
  strokeWidth?: string | number;
  fill?: string;
}

export interface SidebarItemInfo {
  id: string;
  label: string;
  icon: React.ElementType<IconProps>;
  action?: () => void;
}

interface SidebarProps {
  activeItemId: string;
  onItemClick: (id: string) => void;
  onExpandChange?: (isExpanded: boolean) => void;
}

const mainNavItems: SidebarItemInfo[] = [
  { id: 'dashboard', label: 'Bảng điều khiển', icon: Squares2X2Icon },
  { id: 'manage-courses', label: 'Quản lý môn học', icon: BookOpenIcon },
  { id: 'manage-users', label: 'Quản lý người dùng', icon: UsersIcon },
];

const accountNavItems: SidebarItemInfo[] = [
  { id: 'admin-profile', label: 'Hồ sơ quản trị', icon: UserCircleIcon },
  { id: 'settings', label: 'Hộp thư', icon: EnvelopeIcon },
];

const Sidebar: React.FC<SidebarProps> = ({ activeItemId, onItemClick, onExpandChange }) => {
  const navigate = useNavigate();
  const [hasNewWarning, setHasNewWarning] = useState(false);

  const handleItemClick = useCallback((id: string) => {
    if (id === 'manage-students') {
      navigate('/admin/manage-students');
      return;
    }
    onItemClick(id);
    console.log(`Sidebar item clicked: ${id}`);
  }, [onItemClick, navigate]);



  useEffect(() => {
    const violationsRef = ref(realtimeDb, 'exam-violations');
    const handle = onValue(violationsRef, (snapshot) => {
      const data = snapshot.val();
      let arr = [];
      if (data) {
        Object.entries(data).forEach(([examId, users]) => {
          if (typeof users === 'object' && users !== null) {
            Object.entries(users as Record<string, any>).forEach(([userId, info]) => {
              arr.push({ ...info, examId, userId });
            });
          }
        });
      }
      setHasNewWarning(arr.length > 0);
    });
    return () => handle();
  }, []);




  // Lấy user info từ firebase auth
  const user = auth.currentUser;
  const userName = user?.displayName || 'Admin';
  const userEmail = user?.email || '';
  const userPhoto = user?.photoURL || 'https://picsum.photos/seed/user123/40/40';

  return (
    <aside className="bg-slate-900 text-slate-300 flex flex-col fixed top-0 left-0 h-screen z-50 shadow-2xl overflow-y-hidden w-48 sm:w-64 p-2 sm:p-4">
      {/* Header: Logo, Title */}
      <div className="flex items-center w-full mb-5 justify-between">
        <div className="flex items-center">
          <CubeTransparentIcon className="text-sky-400 flex-shrink-0 w-7 h-7" />
          <span className="ml-3 text-xl font-bold text-slate-100">ADMIN MANAGER</span>
        </div>
      </div>



      {/* Main Navigation Items */}
      <nav className="flex-grow space-y-0.5 overflow-y-auto overflow-x-hidden scrollbar-thin scrollbar-thumb-slate-700 scrollbar-track-slate-800/50 pr-0 -mr-0.5">
        <h3 className="px-3 pt-2 pb-1 text-xs font-semibold text-slate-500 uppercase tracking-wider">Chính</h3>
        {mainNavItems.map((item) => (
          <SidebarItem
            key={item.id}
            item={item}
            isActive={activeItemId === item.id}
            isExpanded={true}
            onClick={() => handleItemClick(item.id)}
          />
        ))}
      </nav>

      {/* Account Navigation Items & Profile */}
      <div className="mt-auto pt-3 border-t w-full flex flex-col justify-end border-slate-700/60">
        <h3 className="px-3 pt-1 pb-1 text-xs font-semibold text-slate-500 uppercase tracking-wider">Tài khoản</h3>
        {accountNavItems.map((item) => (
          <SidebarItem
            key={item.id}
            item={item}
            isActive={activeItemId === item.id}
            isExpanded={true}
            onClick={() => handleItemClick(item.id)}
          />
        ))}
        
        {/* User Info / Logout Button */}
        <div className="w-full mt-2">
          <div className="flex items-center w-full p-2.5 rounded-lg group text-left">
            <img
              src={userPhoto}
              alt="User profile"
              className="w-8 h-8 rounded-full border-2 border-slate-600 group-hover:border-sky-500 transition-colors flex-shrink-0"
            />
            <div className="ml-2.5 flex-grow overflow-hidden">
              <p className="text-sm font-semibold text-slate-100 truncate">{userName}</p>
              <p className="text-xs text-slate-400 truncate">{userEmail}</p>
            </div>
            <button
              className="ml-2 flex-shrink-0 text-slate-400 hover:text-red-400 transition-colors"
              aria-label="Đăng xuất"
              onClick={async () => {
                if (window.confirm('Bạn có chắc chắn muốn đăng xuất?')) {
                  await signOut(auth);
                  console.log('Đã đăng xuất!');
                }
              }}
            >
              <ArrowRightOnRectangleIcon className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};

export default Sidebar;