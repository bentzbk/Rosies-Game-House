/** Fictional shops and in-game sign positions. */
export interface Shop { he?: string; en: string; no: number }
const make = (names: string[], offset: number): Shop[] => names.map((en,i)=>({en,no:i*13+offset}));
export const SHOPS_EVEN = make(['Corner Market','Bike Shop','Bookshop','Lunch Counter','Toy Shop','Bakery','Flower Shop','Tea House','Corner Cafe','Music Shop'], 7);
export const SHOPS_ODD = make(['Small Market','Plaza Deli','Pastry Shop','Coffee Stand','Sweets','Gift Shop','Fruit Stand','Sandwiches','Spice Shop','Cinema'], 11);
