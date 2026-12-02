import React from 'react';
import { cn } from '../lib/utils.ts';

export interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tone?: 'light' | 'dark';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'w-8 h-8',
  sm: 'w-9 h-9',
  md: 'w-11 h-11',
  lg: 'w-14 h-14',
};

/**
 * Renders the transparent VisaCert Studio passport & seal mark (`/logo.png`)
 * directly on the surrounding surface without a frame or border box.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'sm',
  tone: _tone = 'light',
  className,
}) => {
  return (
    <img
      src="/logo.png"
      alt="VisaCert Studio logo"
      className={cn(
        'inline-block shrink-0 object-contain select-none bg-transparent',
        SIZE_CLASSES[size],
        className
      )}
      draggable={false}
    />
  );
};
