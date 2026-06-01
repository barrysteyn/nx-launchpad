import { forwardRef } from 'react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { cn } from 'libs/styles/cn';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'label'> & {
  label?: ReactNode;
  hint?: ReactNode;
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
  error?: boolean;
  pill?: boolean;
};

export const Input = forwardRef<HTMLInputElement, Props>(function Input(
  {
    className,
    label,
    hint,
    leftIcon,
    rightSlot,
    error,
    id,
    pill = false,
    ...rest
  },
  ref,
) {
  return (
    <div className="grid gap-1.5">
      {label && (
        <label htmlFor={id} className="text-[13px] font-medium text-foreground">
          {label}
        </label>
      )}
      <div
        className={cn(
          'flex items-center h-11 border bg-background transition-colors',
          pill ? 'rounded-full px-1.5' : 'rounded-md',
          error
            ? 'border-destructive'
            : 'border-border focus-within:border-ring',
        )}
      >
        {leftIcon && (
          <span className={cn('text-muted-foreground', pill ? 'pl-2' : 'pl-3')}>
            {leftIcon}
          </span>
        )}
        <input
          id={id}
          ref={ref}
          className={cn(
            'w-full h-full bg-transparent outline-none text-sm placeholder:text-muted-foreground px-3',
            leftIcon && 'pl-2',
            className,
          )}
          {...rest}
        />
        {rightSlot && (
          <span className={pill ? 'pr-1' : 'pr-2'}>{rightSlot}</span>
        )}
      </div>
      {hint && (
        <p
          className={cn(
            'text-xs',
            error ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {hint}
        </p>
      )}
    </div>
  );
});
