import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils.ts';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[12px] text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]/35 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-45 cursor-pointer select-none',
  {
    variants: {
      variant: {
        default:
          'bg-[#0071E3] text-white hover:bg-[#0077ED] active:bg-[#0062CC] shadow-[0_1px_2px_rgba(0,113,227,0.2)]',
        navy:
          'bg-[#1D1D1F] text-white hover:bg-[#333336] active:bg-black shadow-[0_1px_2px_rgba(0,0,0,0.12)]',
        accent:
          'bg-[#0071E3] text-white hover:bg-[#0077ED] active:bg-[#0062CC] shadow-[0_1px_2px_rgba(0,113,227,0.2)]',
        destructive:
          'bg-[#FFECEF] text-[#D70015] border border-[#F7C6CC] hover:bg-[#FFE0E5] hover:border-[#F0A8B2]',
        outline:
          'border border-[#E5E5EA] bg-[#FFFFFF] text-[#1D1D1F] hover:bg-[#F5F5F7] hover:border-[#D1D1D6]',
        secondary:
          'bg-[#E8E8ED] text-[#1D1D1F] hover:bg-[#DFDFE6] border border-[#E5E5EA]',
        ghost: 'hover:bg-[#F5F5F7] text-[#6E6E73] hover:text-[#1D1D1F]',
        link: 'text-[#0071E3] underline-offset-4 hover:underline hover:text-[#0077ED]',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 rounded-[10px] px-3 text-xs',
        lg: 'h-11 rounded-[12px] px-5 text-sm font-semibold',
        icon: 'h-9 w-9 p-0 rounded-[10px]',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
