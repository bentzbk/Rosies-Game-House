import React from 'react';
import { t } from '../shared/kidsMode';
import { HOME } from './api';
import { Page, Panel } from './ui';

/** All that a copy at a test address shows. It has no sign-in, so it can't tell who may come in. */
export default function NotInTest() {
  return (
    <Page title={t("ROSIE'S GAME HOUSE", 'בית המשחקים של רוזי')}>
      <Panel>
        <p>{t('This is an old test page. The Game House lives here:', 'זה דף בדיקות ישן. בית המשחקים נמצא כאן:')}</p>
        <a href={HOME} className="gb-btn min-h-11 px-3 py-2 text-center font-pixel text-[17px]" style={{ background: '#f0c040' }}>{t('Go to the Game House', 'לבית המשחקים')}</a>
      </Panel>
    </Page>
  );
}
