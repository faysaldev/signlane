'use client';
import { CloudImport } from '@/components/app/cloud';
import { DocTable } from '@/components/app/doc-table';
import { PageFrame } from '@/components/app/shell';
import { useUpload } from '@/components/app/upload';
import { useCan } from '@/components/app/parts';
import { Button } from '@/components/ui/button';
export default function DocumentsPage() {
  const { pick } = useUpload(), send = useCan('send');
  return <PageFrame title="My files" action={send && <><CloudImport /><Button onClick={() => pick()}>Upload a file</Button></>}><DocTable pageSize={15} /></PageFrame>;
}
