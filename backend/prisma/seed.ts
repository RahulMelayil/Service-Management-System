import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

async function main() {
  const branch = await prisma.branch.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: { id: '00000000-0000-0000-0000-000000000001', name: 'Head Office' },
  });

  const adminHash = await bcrypt.hash('Admin@123', 10);
  const staffHash = await bcrypt.hash('Staff@123', 10);

  const users = [
    { name: 'Super Admin', mobile: '9000000001', email: 'admin@example.com', role: 'SUPER_ADMIN' as const, passwordHash: adminHash },
    { name: 'Service Head', mobile: '9000000002', email: 'head@example.com', role: 'SERVICE_HEAD' as const, passwordHash: staffHash },
    { name: 'Engineer One', mobile: '9000000003', email: null, role: 'ENGINEER' as const, passwordHash: staffHash, skills: ['laptop', 'desktop'] },
    { name: 'Engineer Two', mobile: '9000000004', email: null, role: 'ENGINEER' as const, passwordHash: staffHash, skills: ['printer', 'networking'] },
    { name: 'Accounts', mobile: '9000000005', email: 'accounts@example.com', role: 'SALES' as const, passwordHash: staffHash },
  ];
  for (const u of users) {
    await prisma.user.upsert({ where: { mobile: u.mobile }, update: {}, create: { ...u, branchId: branch.id } });
  }

  const spares = [
    { partNo: 'RAM-D4-8G', name: 'RAM DDR4 8GB', unitPrice: 2200, stockQty: 20, hsnCode: '8473' },
    { partNo: 'SSD-512', name: 'SSD 512GB NVMe', unitPrice: 3500, stockQty: 15, hsnCode: '8471' },
    { partNo: 'KB-LAP-UNI', name: 'Laptop keyboard (universal)', unitPrice: 1200, stockQty: 10, hsnCode: '8473' },
    { partNo: 'PRN-ROLLER', name: 'Printer pickup roller kit', unitPrice: 650, stockQty: 25, hsnCode: '8443' },
    { partNo: 'SMPS-450', name: 'SMPS 450W', unitPrice: 1800, stockQty: 8, hsnCode: '8504' },
  ];
  for (const s of spares) {
    await prisma.sparePart.upsert({ where: { partNo: s.partNo }, update: {}, create: { ...s, gstRate: 18 } });
  }

  if ((await prisma.product.count()) === 0) {
    await prisma.product.createMany({
      data: [
        { category: 'Laptop', brand: 'Dell', model: 'Latitude 3540', hsnCode: '8471', price: 52000 },
        { category: 'Laptop', brand: 'HP', model: 'ProBook 440', hsnCode: '8471', price: 56000 },
        { category: 'Printer', brand: 'Canon', model: 'imageCLASS MF3010', hsnCode: '8443', price: 14500 },
        { category: 'Desktop', brand: 'Lenovo', model: 'ThinkCentre neo 50s', hsnCode: '8471', price: 48000 },
      ],
    });
  }

  await prisma.taDaPolicy.upsert({
    where: { grade: 'DEFAULT' },
    update: {},
    create: { grade: 'DEFAULT', twoWheelerPerKm: 4, fourWheelerPerKm: 9, daLocal: 150, daOutstation: 400, lodgingCap: 1500, billRequiredAbove: 200 },
  });

  console.log('Seed complete. Admin login: 9000000001 / Admin@123   Staff: 9000000002-5 / Staff@123');
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
