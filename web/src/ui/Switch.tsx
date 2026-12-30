import { Switch as Radix } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/cn';

export function Switch({ className, ...rest }: ComponentProps<typeof Radix.Root>) {
  return (
    <Radix.Root
      className={cn(
        'h-8 w-14 flex-none rounded-full border-2 border-muted bg-used p-0.5 transition-colors data-[state=checked]:border-baltic data-[state=checked]:bg-baltic',
        className,
      )}
      {...rest}
    >
      <Radix.Thumb className="block size-6 rounded-full bg-muted transition-transform data-[state=checked]:translate-x-6 data-[state=checked]:bg-white motion-reduce:transition-none" />
    </Radix.Root>
  );
}
