// Sign rectangles are fractions of the texture [x0, y0, x1, y1], y from the top, measured on 2026-12-06.
// Names are invented and generic on purpose: never a real Amman business.
export interface SignSpec {
  file: string;
  rect: [number, number, number, number];
  bg: string;
  fg: string;
  arabic: string;
  english?: string;
  band?: string;
}

export const SIGNS: SignSpec[] = [
  { file: 'shop_front5.png', rect: [0.165, 0.065, 0.835, 0.185], bg: '#f3efe4', fg: '#8e1b1b', arabic: 'مفروشات الياسمين', english: 'FURNITURE' },
  { file: 'shop_front6 - copia.png', rect: [0.005, 0.015, 0.855, 0.14], bg: '#f2d33a', fg: '#b3141f', arabic: 'مطعم الياسمين', english: 'RESTAURANT' },
  { file: 'shop_front8.png', rect: [0.07, 0.21, 0.915, 0.385], bg: '#f4f1ea', fg: '#2a2560', arabic: 'مخبز الحارة', english: 'NEIGHBORHOOD BAKERY', band: '#5c2a6e' },
  { file: 'shop_front9.png', rect: [0.03, 0.08, 0.955, 0.335], bg: '#ffffff', fg: '#0f7a63', arabic: 'صيدلية النور', english: 'AL NOOR PHARMACY' },
  { file: 'shop_front11 - copia.png', rect: [0.0, 0.0, 0.975, 0.3], bg: '#1d3f9a', fg: '#ffffff', arabic: 'سندويشات وعصير', english: 'SANDWICHES & JUICE' },
  { file: 'shop_front13 - copia.png', rect: [0.01, 0.03, 0.78, 0.14], bg: '#f6f4ef', fg: '#c0392b', arabic: 'بوظة وسناكات', english: 'ICE CREAM' },
  { file: 'shop_front14.png', rect: [0.025, 0.03, 0.96, 0.225], bg: '#d9262c', fg: '#f7d038', arabic: 'فلافل وحمص', english: 'FALAFEL & HUMMUS' },
  { file: 'shop_front15.png', rect: [0.07, 0.05, 0.95, 0.275], bg: '#c81f25', fg: '#ffffff', arabic: 'شاورما الحارة', english: 'SHAWARMA' },
  { file: 'shop_front16 - copia- UPSCALED.png', rect: [0.09, 0.09, 0.915, 0.405], bg: '#e9ebec', fg: '#2b2b2b', arabic: 'مقهى ونت', english: 'CAFE & INTERNET' },
  { file: 'building_5c - UPSCALED - NO DOOR GLASS.png', rect: [0.5, 0.06, 0.7, 0.42], bg: '#1f9a8a', fg: '#ffffff', arabic: 'خلويات', english: 'MOBILES' },
  { file: 'shutters_1.png', rect: [0.095, 0.0, 0.92, 0.105], bg: '#20407a', fg: '#f1ead8', arabic: 'بنشر', english: 'TYRES' },
  { file: 'warehouse_shutters1-copia.png', rect: [0.0, 0.0, 0.9, 0.15], bg: '#e6e2d6', fg: '#6b3a2a', arabic: 'مستودع الأخوين', english: 'WAREHOUSE' },
  { file: 'shop_front10 - copia.png', rect: [0.07, 0.05, 0.43, 0.19], bg: '#eef3f1', fg: '#1f5f7a', arabic: 'مخبز الشام', english: 'BAKERY' },
];
