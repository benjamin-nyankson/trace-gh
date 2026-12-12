'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { Button } from './button';
import { Input } from './input';

export function PasswordInput({
  ref,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  ref?: Ref<HTMLInputElement> | undefined;
}): ReactNode {
  const [visible, setVisible] = useState(false);
  return (
    <span className="relative block">
      <Input ref={ref} type={visible ? 'text' : 'password'} className="pr-12" {...props} />
      <Button
        variant="ghost"
        size="icon-sm"
        // Keep the press effect from overriding the centring transform.
        className="absolute top-1/2 right-1.5 -translate-y-1/2 active:-translate-y-1/2"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        onClick={() => {
          setVisible((v) => !v);
        }}
      >
        {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </Button>
    </span>
  );
}
