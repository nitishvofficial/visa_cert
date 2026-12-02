import * as React from 'react';
import { cn } from '../../lib/utils.ts';

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          'flex h-10 w-full rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#1D1D1F] transition-colors placeholder:text-[#86868B] hover:border-[#C7C7CC] focus:border-[#0071E3] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15 disabled:cursor-not-allowed disabled:bg-[#F5F5F7] disabled:text-[#6E6E73] tabular-nums',
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

export { Input };
