import React from 'react';

interface BrandMarkProps {
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const BrandMark: React.FC<BrandMarkProps> = ({ logoUrl, size = 'md' }) => {
  const dims =
    size === 'sm' ? 'h-8 w-8 text-[10px]' : size === 'lg' ? 'h-14 w-14 text-xs' : 'h-10 w-10 text-[11px]';

  if (logoUrl && logoUrl.startsWith('data:image/')) {
    return (
      <img
        src={logoUrl}
        alt="AMC Engineering College Official Logo"
        referrerPolicy="no-referrer"
        className={`${dims} rounded-md object-contain bg-white border border-slate-200 p-0.5 shrink-0`}
      />
    );
  }

  // Official logo upload placeholder — never invents or imitates an official emblem
  return (
    <div
      title="Official AMC Logo Placeholder (Uploadable by Administrator)"
      className={`${dims} rounded-md bg-[#0B1D3A] border border-[#D98A16]/70 text-[#F5C469] font-mono font-semibold flex items-center justify-center tracking-tight shrink-0`}
    >
      AMC
    </div>
  );
};
