'use client';
import dynamic from 'next/dynamic';
import { use } from 'react';
const DocumentScreen = dynamic(() => import('@/components/editor/document-screen'), { ssr: false, loading: () => <div className="h-full animate-pulse bg-tile" /> });
export default function DocumentPage({ params }: { params: Promise<{ id: string }> }) { const { id } = use(params); return <DocumentScreen key={id} id={id} />; }
