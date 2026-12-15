import React from 'react';
import { LayoutGrid as Layout, Scissors, Zap, FileType2 as FileType, ShieldCheck, Shield } from 'lucide-react';
import { BrandHeader } from './ui/Brand';
import type { ToolCategory } from '../types';
import { useAppStore } from '../store/appStore';
import { getToolById, getToolsByCategory, TOOL_REGISTRY } from '../registry/toolRegistry';

const CATEGORIES: { id: ToolCategory; label: string; icon: React.FC<any> }[] = [
  { id: 'All' as ToolCategory, label: 'All Tools', icon: Layout },
  { id: 'Organize' as ToolCategory, label: 'Organize', icon: Scissors },
  { id: 'Optimize' as ToolCategory, label: 'Optimize', icon: Zap },
  { id: 'Convert' as ToolCategory, label: 'Convert', icon: FileType },
  { id: 'Security' as ToolCategory, label: 'Security', icon: ShieldCheck },
];

export const SidebarContent: React.FC = () => {
  const {
    activeCategory,
    selectedTool,
    setActiveCategory,
    setSelectedTool,
    setIsMobileMenuOpen,
  } = useAppStore();
  const currentTool = selectedTool ? getToolById(selectedTool) : undefined;

  return (
    <div className="flex flex-col h-full justify-between space-y-6">
      <div className="space-y-6">
        {/* Brand header */}
        <div className="pt-1">
          <BrandHeader />
        </div>

        {/* Categories Navigation */}
        <div className="space-y-1">
          <p className="px-3 text-[10px] font-bold uppercase text-slate-400 dark:text-slate-500 tracking-wider mb-2 flex items-center justify-between">
            <span>Workspaces</span>
            <span className="font-mono text-[9px] text-slate-400">{TOOL_REGISTRY.length}</span>
          </p>
          {CATEGORIES.map((cat) => {
            const isActive = activeCategory === cat.id;
            const CategoryIcon = cat.icon;
            const toolCount = cat.id === 'All' ? TOOL_REGISTRY.length : getToolsByCategory(cat.id).length;

            return (
              <button
                key={cat.id}
                onClick={() => {
                  setActiveCategory(cat.id);
                  setSelectedTool(null);
                  setIsMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <CategoryIcon className="w-3.5 h-3.5" />
                  <span>{cat.label}</span>
                </div>
                <span
                  className={`text-[10px] font-mono px-1 py-0.2 rounded ${
                    isActive
                      ? 'bg-surface text-white dark:bg-slate-900/20 dark:text-slate-900'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {toolCount}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Tool Chip */}
        {currentTool && (
          <div className="p-3 bg-slate-100 rounded-md text-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
            <div className="p-1.5 rounded bg-slate-900 text-white dark:bg-surface dark:text-slate-950">
              <Layout className="w-3.5 h-3.5" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold truncate text-slate-900 ">{currentTool.name}</p>
              <p className="text-[9px] font-mono text-slate-500 uppercase">Active Workspace</p>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Privacy & Security Badge */}
      <div className="p-3 rounded-md bg-slate-50 border border-slate-200 dark:border-slate-800 text-left space-y-1">
        <div className="flex items-center gap-1.5 text-slate-800 text-xs font-semibold">
          <Shield className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          <span>Local Client-Side</span>
        </div>
        <p className="text-[10px] text-slate-500 leading-normal">
          Zero data uploads. Documents are processed entirely in your browser sandbox.
        </p>
      </div>
    </div>
  );
};