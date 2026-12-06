-- CreateEnum
CREATE TYPE "ProductStatus" AS ENUM ('IDEA', 'RESEARCHING', 'AWAITING_TEST', 'TESTING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "Seasonality" AS ENUM ('UNKNOWN', 'EVERGREEN', 'SEASONAL');

-- CreateEnum
CREATE TYPE "DataSource" AS ENUM ('MANUAL', 'AI_ESTIMATE');

-- CreateEnum
CREATE TYPE "SignalKind" AS ENUM ('DEMAND', 'COMPETITION', 'ADVERTISING', 'UNIQUENESS');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "usdToDzd" DOUBLE PRECISION NOT NULL DEFAULT 135,
    "rateConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "defaultDeliveryDzd" DOUBLE PRECISION,
    "defaultAdCostDzd" DOUBLE PRECISION,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Category" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,

    CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "categoryId" TEXT,
    "nameFr" TEXT NOT NULL,
    "nameAr" TEXT,
    "imageUrl" TEXT,
    "supplierName" TEXT,
    "supplierUrl" TEXT,
    "chinaPriceUsd" DOUBLE PRECISION,
    "shippingCostUsd" DOUBLE PRECISION,
    "customsCostUsd" DOUBLE PRECISION,
    "deliveryCostDzd" DOUBLE PRECISION,
    "adCostPerOrderDzd" DOUBLE PRECISION,
    "sellingPriceDzd" DOUBLE PRECISION,
    "fieldSources" JSONB NOT NULL DEFAULT '{}',
    "weightGrams" INTEGER,
    "lengthCm" DOUBLE PRECISION,
    "widthCm" DOUBLE PRECISION,
    "heightCm" DOUBLE PRECISION,
    "isFragile" BOOLEAN NOT NULL DEFAULT false,
    "hasRestrictions" BOOLEAN NOT NULL DEFAULT false,
    "targetAudience" TEXT,
    "problemSolved" TEXT,
    "solvesProblem" BOOLEAN,
    "seasonality" "Seasonality" NOT NULL DEFAULT 'UNKNOWN',
    "seasonNote" TEXT,
    "notes" TEXT,
    "tags" TEXT[],
    "status" "ProductStatus" NOT NULL DEFAULT 'IDEA',
    "rejectionReason" TEXT,
    "score" INTEGER,
    "scoreCoverage" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductSignal" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "kind" "SignalKind" NOT NULL,
    "rating" INTEGER NOT NULL,
    "source" "DataSource" NOT NULL,
    "evidence" TEXT,
    "evidenceUrl" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductSignal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiReport" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Setting_userId_key" ON "Setting"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Category_ownerId_name_key" ON "Category"("ownerId", "name");

-- CreateIndex
CREATE INDEX "Product_ownerId_status_idx" ON "Product"("ownerId", "status");

-- CreateIndex
CREATE INDEX "Product_ownerId_score_idx" ON "Product"("ownerId", "score");

-- CreateIndex
CREATE INDEX "Product_ownerId_categoryId_idx" ON "Product"("ownerId", "categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "ProductSignal_productId_kind_key" ON "ProductSignal"("productId", "kind");

-- CreateIndex
CREATE INDEX "AiReport_productId_createdAt_idx" ON "AiReport"("productId", "createdAt");

-- AddForeignKey
ALTER TABLE "Setting" ADD CONSTRAINT "Setting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Category" ADD CONSTRAINT "Category_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductSignal" ADD CONSTRAINT "ProductSignal_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiReport" ADD CONSTRAINT "AiReport_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
