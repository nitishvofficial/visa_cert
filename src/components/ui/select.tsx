import * as React from 'react';
import { cn } from '../../lib/utils.ts';

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        className={cn(
          'flex h-10 w-full rounded-[12px] border border-[#E5E5EA] bg-[#FFFFFF] px-3.5 py-2 text-sm text-[#1D1D1F] transition-colors hover:border-[#C7C7CC] focus:border-[#0071E3] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/15 disabled:cursor-not-allowed disabled:bg-[#F5F5F7] disabled:text-[#6E6E73] cursor-pointer',
          className
        )}
        {...props}
      >
        {children}
      </select>
    );
  }
);
Select.displayName = 'Select';

export { Select };
