'use client';
import { createContext, use } from 'react';
/** The site around this page, when the editor is shown inside one. Links into the rest of the app are left out then. */
const Ctx = createContext<string | null>(null);
export const EmbedProvider = Ctx.Provider;
export const useEmbedded = () => use(Ctx);
