import { AcademicCapIcon, ChartBarIcon, CubeTransparentIcon } from '../../left-bar/icons';

const tabs = [
  { id: 'tests', label: 'Bài thi của tôi', icon: AcademicCapIcon },
  { id: 'results', label: 'Lịch sử bài thi', icon: ChartBarIcon },
];

const UserCourseSidebar = ({ activeTab, onTabChange }: { activeTab: string, onTabChange: (id: string) => void }) => {
  const handleGoHome = () => {
    window.location.href = '/user';
  };
  return (
    <aside className="bg-white border-r shadow-lg min-h-screen flex flex-col w-64 p-6">
      {/* Header với nút về trang chủ */}
      <div className="flex items-center w-full mb-6 justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={handleGoHome}
            aria-label="Về trang chủ"
            className="p-1.5 rounded-full text-sky-600 hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <CubeTransparentIcon className="w-7 h-7" />
          </button>
          <h2 className="text-xl font-bold text-slate-800 tracking-tight">Khóa học</h2>
        </div>
      </div>
      <nav className="flex flex-col gap-2 w-full">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              className={`flex items-center gap-3 px-4 py-2 rounded-lg font-semibold transition-colors text-base w-full
                ${isActive ? 'bg-sky-600 text-white shadow' : 'bg-slate-100 text-slate-700 hover:bg-sky-100'}
              `}
              onClick={() => onTabChange(tab.id)}
            >
              <Icon className={`w-6 h-6 ${isActive ? 'text-white' : 'text-sky-600'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
};

export default UserCourseSidebar;