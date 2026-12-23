'use client';
import { Addins, Alerts, Passkeys } from '@/components/app/devices';
import { SettingsFrame } from '@/components/app/settings';
import { useMe } from '@/lib/hooks';
export default function Page() { const { data: me } = useMe(); return <SettingsFrame><title>Devices and apps</title>{me && <div className="grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-6">{!me.sso && <Passkeys />}<Alerts /><Addins /></div>}</SettingsFrame>; }
