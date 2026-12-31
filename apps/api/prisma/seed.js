import { createDatabase } from '../src/infrastructure/database/client.js';
import { seedDatabase } from '../src/infrastructure/database/seed.js';
const db = createDatabase();
try { await seedDatabase(db); console.log('Seeded default rules.'); }
finally { await db.$disconnect(); }
