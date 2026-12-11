import { createContext, useContext, useEffect, useState, useRef, useCallback, type ReactNode } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import AppButton from '@/components/ui/app-button';
import { useSession } from '@/contexts/SessionContext';
import { sessionGeneration, subscribeSessionInvalidation } from '@/services/sessionTokens';
import { deviceHealth } from './deviceHealth';
import type { Collection, HealthData } from './healthRepository';

type Workspace = { data: HealthData; getToken: () => Promise<string | null>; update: (change: (old: HealthData) => HealthData) => Promise<boolean>; busy: boolean };
const Context = createContext<Workspace | null>(null);
export function HealthWorkspace({ children }: {children: ReactNode}) {
  const { user, loading, getToken } = useSession();
  const [observedEpoch, setObservedEpoch] = useState(sessionGeneration);
  useEffect(() => subscribeSessionInvalidation(setObservedEpoch), []);
  const epoch = sessionGeneration();
  if (loading || observedEpoch !== epoch) return <ActivityIndicator accessibilityLabel="Checking session"/>;
  if (!user) return <AppText>Sign in to access health records.</AppText>;
  return <OwnerWorkspace key={user.id+':'+epoch} owner={user.id} epoch={epoch} getToken={getToken}>{children}</OwnerWorkspace>;
}
function OwnerWorkspace({ owner, epoch, getToken, children }: {owner: string; epoch: number; getToken: () => Promise<string | null>; children: ReactNode}) {
  const [data, setData] = useState<HealthData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const current = useCallback(() => mounted.current && epoch === sessionGeneration(), [epoch]);
  useEffect(() => {
    let active = true;
    void deviceHealth.load(owner).then(v => { if (active && current()) { setData(v); setFailed(false); } }, () => { if (active && current()) setFailed(true); });
    return () => { active = false; };
  }, [owner, current, attempt]);
  async function update(change: (old: HealthData) => HealthData): Promise<boolean> {
    if (!current() || locked.current) return false;
    locked.current = true; setBusy(true);
    try {
      const result = await deviceHealth.update(owner, change, current);
      if (!current()) return false;
      setData(result.data);
      if (!result.cleaned) Alert.alert('Saved, but cleanup incomplete', 'An older protected copy could not be removed. Retry another save or contact support.');
      return true;
    } catch {
      if (current()) Alert.alert('Health record not saved', 'Your previous saved data is unchanged. Please try again.');
      return false;
    } finally { locked.current = false; if (current()) setBusy(false); }
  }
  if (failed) return <View><AppText>Unable to read protected health records. Existing records have not been replaced.</AppText><AppButton title="Retry" onPress={() => {setFailed(false); setAttempt(v=>v+1);}}/></View>;
  if (!data) return <ActivityIndicator accessibilityLabel="Loading health records"/>;
  return <Context.Provider value={{data, update, busy, getToken}}>{children}</Context.Provider>;
}
export function useHealthWorkspace() { const value = useContext(Context); if (!value) throw new Error('Health workspace is missing.'); return value; }
export function useHealthCollection<K extends Collection>(key: K): [HealthData[K], (change: (old: HealthData[K]) => HealthData[K]) => Promise<boolean>] {
  const {data, update} = useHealthWorkspace();
  return [data[key], change => update(old => ({...old, [key]: change(old[key])}))];
}
