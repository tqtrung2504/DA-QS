import { CubeTransparentIcon, QuestionMarkCircleIcon, ClipboardDocumentListIcon, PuzzlePieceIcon, UsersIcon } from './icons';

const tabs = [
  { id: 'questions', label: 'Quản trị câu hỏi', icon: QuestionMarkCircleIcon },
  { id: 'tests', label: 'Quản trị bài thi', icon: ClipboardDocumentListIcon },
  { id: 'scores', label: 'Quản trị điểm số', icon: PuzzlePieceIcon },
  { id: 'students', label: 'Quản trị sinh viên', icon: UsersIcon },
];

const CourseSidebar = ({ activeTab, onTabChange }: { activeTab: string, onTabChange: (id: string) => void }) => {
  const handleGoHome = () => {
    window.location.href = '/admin';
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
          <h2 className="text-xl font-bold text-slate-800 tracking-tight">Quản trị môn học</h2>
        </div>
      </div>
      <nav className="flex flex-col gap-2 w-full">
        {tabs.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              className={`flex items-center gap-3 px-4 py-2 rounded-lg font-semibold transition-colors text-base w-full
                ${activeTab === tab.id ? 'bg-sky-600 text-white shadow' : 'bg-slate-100 text-slate-700 hover:bg-sky-100'}
              `}
              onClick={() => onTabChange(tab.id)}
            >
              <Icon className="w-5 h-5 flex-shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
};

export default CourseSidebar; 