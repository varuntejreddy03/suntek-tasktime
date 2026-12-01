// Resets the demo account with a week of sample data. Run: npm run seed
import { PrismaClient } from "@prisma/client";
import { DEMO, resetDemo } from "../src/lib/demo";

const prisma = new PrismaClient();

resetDemo(prisma)
  .then(() => console.log(`Seeded ${DEMO.email}`))
  .finally(() => prisma.$disconnect());
