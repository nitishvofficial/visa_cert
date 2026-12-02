import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils.ts';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors select-none whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'border border-[#E5E5EA] bg-[#F5F5F7] text-[#1D1D1F]',
        navy: 'bg-[#1D1D1F] text-white border border-[#1D1D1F]',
        blue: 'bg-[#0071E3]/10 text-[#0071E3] border border-[#0071E3]/20',
        secondary: 'bg-[#E8E8ED] text-[#1D1D1F] border border-[#E5E5EA]',
        destructive: 'border border-[#F7C6CC] bg-[#FFECEF] text-[#D70015]',
        outline: 'text-[#1D1D1F] border border-[#E5E5EA] bg-[#FFFFFF]',
        emerald: 'bg-[#EAF7ED] text-[#1E7E34] border border-[#C6EBD0]',
        amber: 'bg-[#FFF6E5] text-[#9A5B00] border border-[#F2DCB1]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
