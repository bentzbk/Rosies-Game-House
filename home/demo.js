/** Made-up lists for the test copy, to look at the phone's pages without anyone's real ones: home/?demo. Never part of the live site. */
const L = (text, list, more = {}) => ({ id: text, type: 'list', text, list, done: false, who: 'Ben', ...more });
const soon = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
// as it looks when signed in: the whole bar, and a heart that goes nowhere
localStorage.setItem('gh-home', 'in'); GameHouse.hearts = { waiting: 0, add: () => false, go: async () => ({}) }; dispatchEvent(new Event('gamehouse'));
export default [{ displayName: 'Ben Demo', email: 'demo@example.com', getIdToken: async () => '' }, [
  L('Call the plumber about the kitchen tap', 'To-dos', { for: 'Ben' }), L('Return the library books', 'To-dos', { for: 'Ben', who: 'Shay' }), L('Pick a paint colour for the bedroom, the samples are in the drawer by the door', 'Home'), L('לתלות את התמונות בסלון', 'Home'), L('Book a table for the anniversary', 'Errands & planning'),
  L('Glaze for the studio', 'To-dos', { for: 'Shay', who: 'Shay' }), L('חלב', 'Shopping'), L('Tomatoes', 'Shopping'), L('Olive oil, the big one https://example.com/oil', 'Shopping'), L('Batteries', 'Shopping'), L('Bread', 'Shopping', { done: true }),
  { id: 'e1', type: 'ev', text: 'Dinner with friends', date: soon(2), time: '20:00', who: 'Both' }, { id: 'e2', type: 'ev', text: 'Ceramics class', date: soon(5), time: '18:30', who: 'Shay' },
  { id: 'p1', type: 'pkg', text: 'Desk lamp', status: 'On the way', carrier: 'Post', who: 'Shay' }, { id: 'p2', type: 'pkg', text: 'Books', status: 'Delivered', carrier: 'Courier', who: 'Ben' },
  { id: 'i1', type: 'idea', text: 'Weekend by the lake', tags: ['trips'], who: 'Ben' }, { id: 'pl', type: 'plan', text: 'A trip', when: 'Spring 2030', details: '', who: 'Ben' },
], { to: 'Shay' }];
