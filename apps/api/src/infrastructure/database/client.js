import '../../config/index.js';
import { PrismaClient } from '@prisma/client';
export function createDatabase(options = {}) { return new PrismaClient(options); }
