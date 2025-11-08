# Supabase Setup Guide

Quick reference guide for setting up Supabase with this project.

## Step-by-Step Instructions

### 1. Create Supabase Account & Project

1. Visit [https://supabase.com](https://supabase.com)
2. Click **"Start your project"** or **"Sign in"**
3. Sign up with GitHub, Google, or email
4. Click **"New Project"**
5. Fill in:
   - **Name**: `tanstack-dashboards` (or any name you prefer)
   - **Database Password**: Create a strong password ⚠️ **SAVE THIS PASSWORD**
   - **Region**: Choose the region closest to you
   - **Pricing Plan**: Free tier is fine for development
6. Click **"Create new project"**
7. Wait 2-3 minutes for provisioning

### 2. Get Your Connection String

1. In your Supabase project dashboard, click **Settings** (gear icon in left sidebar)
2. Click **Database** in the settings menu
3. Scroll down to **"Connection string"** section
4. Click the **"URI"** tab
5. You'll see a connection string like:
   ```
   postgresql://postgres:[YOUR-PASSWORD]@[PROJECT-REF].supabase.co:5432/postgres
   ```
6. Copy this string

### 3. Update Your `.env.local` File

1. In your project root, create or edit `.env.local`
2. Add your connection string:
   ```env
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@YOUR_PROJECT_REF.supabase.co:5432/postgres?pgbouncer=true&connection_limit=1"
   ```
3. Replace:
   - `YOUR_PASSWORD` with your database password
   - `YOUR_PROJECT_REF` with your project reference (found in the connection string)

**Example:**
```env
DATABASE_URL="postgresql://postgres:MySecurePassword123@abcdefghijklmnop.supabase.co:5432/postgres?pgbouncer=true&connection_limit=1"
```

### 4. Push Schema & Seed Database

Run these commands in your terminal:

```bash
# Push Prisma schema to Supabase
npm run db:push

# Seed the database with VC fund data
npm run db:seed
```

You should see output like:
```
✅ Created Fund 2017 - [Company Name] with 150,000,000 commitments
✅ Created Fund 2018 - [Company Name] with 200,000,000 commitments
...
✅ Seeding complete!
```

### 5. Verify Setup

1. Start your dev server:
   ```bash
   npm run dev
   ```

2. Navigate to `http://localhost:3000/dashboard/vc`

3. You should see the VC Fund Dashboard with:
   - Fast-loading KPI cards (IRR, TVPI, DPI, Dry Powder)
   - Sector allocations (loading after ~2.5s)
   - Exit pipeline (loading after ~2.5s)
   - Company metrics table (loading after ~2.5s)

## Troubleshooting

### Connection Error
If you get `Can't reach database server`, check:
- Your `.env.local` file exists and has the correct `DATABASE_URL`
- The password in the connection string matches your Supabase database password
- Your Supabase project is fully provisioned (wait a few minutes if just created)

### Schema Push Fails
- Make sure your Supabase project is active (not paused)
- Check that you have the correct connection string format
- Try using the direct connection string (without `pgbouncer=true`) if issues persist

### Seed Fails
- Ensure `db:push` completed successfully first
- Check that your Supabase project hasn't hit any free tier limits
- Verify the connection string is correct

## Useful Supabase Links

- **Dashboard**: [https://app.supabase.com](https://app.supabase.com)
- **Documentation**: [https://supabase.com/docs](https://supabase.com/docs)
- **Table Editor**: In your Supabase dashboard → **Table Editor** (view your data)
- **SQL Editor**: In your Supabase dashboard → **SQL Editor** (run queries)

## Next Steps

Once your database is set up:
- View your data in Supabase Table Editor
- Explore the dashboard at `/dashboard/vc`
- Check out the seed data structure in `seed.ts`
- Modify analytics queries in `src/lib/vc-analytics.ts`

