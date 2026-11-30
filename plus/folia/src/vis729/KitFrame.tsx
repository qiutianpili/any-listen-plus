// The 0.7.29 settings panels are built from Folia's settings kit, which reads its colours and motion from
// CSS variables the upstream settings window sets. Our sheet is not that window, so each panel gets them here.
import React from 'react';
import type { Theme } from '../../folia-src/types';
import { settingsTokens } from '../../folia-src-729/components/modal/settings/kit/kitTheme';
import { kitMotionTokens } from '../../folia-src-729/components/modal/settings/kit/motion';

export const KitFrame: React.FC<{ isDaylight: boolean; theme: Theme; children: React.ReactNode }> = ({ isDaylight, theme, children }) => (
    <div className="st-window fal-kit space-y-3 text-[color:var(--st-t1)]"
        style={{ ['--text-primary' as string]: theme.primaryColor, ...settingsTokens(isDaylight, theme as any), ['--st-card' as string]: 'transparent', ...kitMotionTokens(false) }}>
        {children}
    </div>
);
