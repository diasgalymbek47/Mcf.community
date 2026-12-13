import { useEffect, useRef, useState } from 'react';
import { Check, Grip, KanbanSquare, Server } from 'lucide-react';

export type ActiveApp = 'tracker' | 'mockserver';

interface AppSwitcherProps {
  activeApp: ActiveApp;
  onSelectApp: (app: ActiveApp) => void;
}

const APPS: {
  id: ActiveApp;
  name: string;
  description: string;
  gradient: string;
  icon: typeof KanbanSquare;
}[] = [
  {
    id: 'tracker',
    name: 'MCF Tracker',
    description: 'Канбан, задачи, вложения, документация и теги',
    gradient: 'linear-gradient(135deg, #0052CC 0%, #2684FF 100%)',
    icon: KanbanSquare,
  },
  {
    id: 'mockserver',
    name: 'MCF MockServer',
    description: 'Управление MockServer: Моки, Forward, Callback и логи',
    gradient: 'linear-gradient(135deg, #5E4DB2 0%, #2898BD 100%)',
    icon: Server,
  },
];

export function AppSwitcher({ activeApp, onSelectApp }: AppSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="app-switcher" ref={containerRef}>
      <button
        type="button"
        className={`app-switcher__trigger ${open ? 'app-switcher__trigger--open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-label="Переключить приложение"
        aria-expanded={open}
        title="Приложения MCF Community"
      >
        <Grip size={19} />
      </button>

      {open && (
        <div className="app-switcher__menu" role="menu">
          <div className="app-switcher__heading">ПРИЛОЖЕНИЯ MCF COMMUNITY</div>
          <div className="app-switcher__list">
            {APPS.map((app) => {
              const Icon = app.icon;
              const isCurrent = app.id === activeApp;
              return (
                <button
                  key={app.id}
                  type="button"
                  role="menuitem"
                  className={`app-switcher__item ${isCurrent ? 'app-switcher__item--active' : ''}`}
                  onClick={() => {
                    onSelectApp(app.id);
                    setOpen(false);
                  }}
                >
                  <span className="app-switcher__icon" style={{ background: app.gradient }}>
                    <Icon size={17} />
                  </span>
                  <span className="app-switcher__meta">
                    <strong>{app.name}</strong>
                    <span>{app.description}</span>
                  </span>
                  {isCurrent && <Check size={16} className="app-switcher__check" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
