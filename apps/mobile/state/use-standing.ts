import { useState } from 'react';
import { letterActionFailureText } from '../domain/letter-action';
import { noShowView, type NoShowView } from '../domain/standing';
import { setLeadWithStoryOn } from '../lib/letters-sync';
import { useAppStore } from './app-store';

/** 만남에 관한 안내 — 서버 계정이면 서버의 상태 */
export function useNoShowView(): NoShowView {
  const noShowReports = useAppStore(s => s.noShowReports);
  const noShowAppeal = useAppStore(s => s.noShowAppeal);
  const serverLetters = useAppStore(s => s.serverLetters);
  const serverStanding = useAppStore(s => s.serverStanding);
  return noShowView({ noShowReports, noShowAppeal, serverLetters, serverStanding }, new Date());
}

/** 이야기 먼저 보여 주기 — 저장하지 못하면 그대로 두고 안내한다 */
export function useLeadWithStory(): { on: boolean; saving: boolean; failure?: string; change: (on: boolean) => void } {
  const on = useAppStore(s => !!s.settings.leadWithStory);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<string>();
  const change = (next: boolean) => {
    if (saving) return;
    setSaving(true);
    setFailure(undefined);
    void setLeadWithStoryOn(next).then(result => {
      setSaving(false);
      if (result !== 'ok') setFailure(letterActionFailureText('lead', result));
    });
  };
  return { on, saving, failure, change };
}
