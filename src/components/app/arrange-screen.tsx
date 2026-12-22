'use client';
import dynamic from 'next/dynamic';
import { Loading } from './parts';
import { PageFrame } from './shell';
const Arrange = dynamic(() => import('./arrange'), { ssr: false, loading: () => <PageFrame title="Arrange pages"><Loading /></PageFrame> });
export const ArrangeScreen = () => <Arrange />;
