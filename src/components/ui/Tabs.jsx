/**
 * Reusable horizontal tabs navigation with optional item counts.
 */
export default function Tabs({ tabs = [], activeTab, onChange, className = '' }) {
  return (
    <div className={`border-b border-border ${className}`} role="tablist">
      <div className="-mb-px flex flex-wrap gap-1 sm:gap-2">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange?.(tab.id)}
              className={`inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none ${
                isActive
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted hover:border-border hover:text-text'
              }`}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-mono leading-none ${
                    isActive ? 'bg-primary-soft text-primary' : 'bg-bg text-muted'
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
