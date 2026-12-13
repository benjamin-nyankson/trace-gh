'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { REPORT_LIMITS } from '@tracegh/constants';
import type { DisputeDto } from '@tracegh/types';
import { useState, type ReactNode } from 'react';
import { PanelError } from '@/components/states/error-state';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Textarea } from '@/components/ui/input';
import { apiData } from '@/lib/api/client';
import { keys } from '@/lib/api/keys';

/** "This is my number: dispute". The number is the one just checked; it is never shown elsewhere. */
export function DisputeDialog({
  open,
  onOpenChange,
  number,
  nationalFormat,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  number: string;
  nationalFormat: string;
}): ReactNode {
  const queryClient = useQueryClient();
  const [statement, setStatement] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [tried, setTried] = useState(false);
  const create = useMutation({
    mutationFn: () =>
      apiData<DisputeDto>('/disputes', {
        method: 'POST',
        body: { number, statement: statement.trim(), confirm: true },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: keys.disputes() });
    },
  });
  const length = statement.trim().length;
  const short = length < REPORT_LIMITS.disputeStatementMinLength;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setStatement('');
          setConfirm(false);
          setTried(false);
          create.reset();
        }
      }}
    >
      <DialogContent
        className="max-w-[520px]"
        title={create.isSuccess ? 'Dispute sent' : `Dispute reports about ${nationalFormat}`}
        description={
          create.isSuccess
            ? `Reference ${create.data.reference}. While it's under review, people checking the number see “Dispute under review”. Moderators usually reply within 7 days.`
            : 'Tell moderators why the reports are wrong, for example that you got this number recently. They never see who reported it, and reporters never see you.'
        }
        footer={
          create.isSuccess ? (
            <DialogClose asChild>
              <Button variant="primary">Done</Button>
            </DialogClose>
          ) : (
            <>
              <DialogClose asChild>
                <Button>Cancel</Button>
              </DialogClose>
              <Button
                variant="primary"
                disabled={create.isPending}
                onClick={() => {
                  setTried(true);
                  if (!short && confirm) create.mutate();
                }}
              >
                {create.isPending ? 'Sending…' : 'Send dispute'}
              </Button>
            </>
          )
        }
      >
        {create.isSuccess ? null : (
          <div className="grid gap-3">
            <Field
              label="Why are the reports wrong?"
              hint={`Don't include other people's personal data. ${String(length)} / ${String(REPORT_LIMITS.disputeStatementMaxLength)}`}
              error={
                tried && short
                  ? `Add a little more detail: at least ${String(REPORT_LIMITS.disputeStatementMinLength)} characters.`
                  : undefined
              }
            >
              <Textarea
                rows={4}
                maxLength={REPORT_LIMITS.disputeStatementMaxLength}
                value={statement}
                onChange={(e) => {
                  setStatement(e.target.value);
                }}
              />
            </Field>
            <Checkbox
              label="I use this number, and this is true to the best of my knowledge."
              checked={confirm}
              onChange={(e) => {
                setConfirm(e.target.checked);
              }}
              aria-invalid={tried && !confirm ? true : undefined}
            />
            {tried && !confirm ? (
              <Banner tone="error">Confirm that you use this number to continue.</Banner>
            ) : null}
            {create.isError ? (
              <PanelError error={create.error} title="Couldn't send the dispute." />
            ) : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
