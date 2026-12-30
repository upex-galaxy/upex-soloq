'use client';

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { BellRing, Check, Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { usePlanState, useStartCheckout } from '@/hooks/subscription';
import { UPGRADE_BUTTON_LABEL } from '@/lib/pro-gate';

interface UpgradePromptContextValue {
  openUpgradePrompt: () => void;
}

const UpgradePromptContext = createContext<UpgradePromptContextValue>({
  openUpgradePrompt: () => undefined,
});

export function useUpgradePrompt() {
  return useContext(UpgradePromptContext);
}

export function UpgradePromptProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { gate } = usePlanState();
  const { startCheckout, redirecting } = useStartCheckout();

  const openUpgradePrompt = useCallback(() => {
    if (gate.offersUpgrade) setOpen(true);
  }, [gate.offersUpgrade]);

  const value = useMemo(() => ({ openUpgradePrompt }), [openUpgradePrompt]);

  return (
    <UpgradePromptContext.Provider value={value}>
      {children}
      <Dialog open={open && gate.offersUpgrade} onOpenChange={setOpen}>
        <DialogContent data-testid="upgrade_prompt">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BellRing className="h-5 w-5" />
              Recordatorios automáticos con Pro
            </DialogTitle>
            <DialogDescription data-testid="upgrade_prompt_description">
              Las facturas vencidas se siguen por correo sin trabajo manual.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm" data-testid="upgrade_prompt_includes">
            <p className="font-medium">Pro incluye:</p>
            <ul className="space-y-2">
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-primary" />
                Todo lo del plan Gratis
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-4 w-4 text-primary" />
                Recordatorios automáticos
              </li>
            </ul>
          </div>
          <DialogFooter>
            <Button
              onClick={startCheckout}
              disabled={redirecting}
              data-testid="upgrade_prompt_button"
            >
              {redirecting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {UPGRADE_BUTTON_LABEL}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </UpgradePromptContext.Provider>
  );
}
