import React from 'react';
import { Btn, Page, Panel } from './ui';

/** What every online page shows in the test app, for whoever still gets there by a link. */
export default function NotInTest() {
  const home = () => { window.location.hash = '#/'; };
  return (
    <Page title="Online play" onBack={home}>
      <Panel>
        <p>Playing friends online isn't in the test app. It still works on the Game House web page.</p>
        <Btn main onClick={home}>Back to the house</Btn>
      </Panel>
    </Page>
  );
}
