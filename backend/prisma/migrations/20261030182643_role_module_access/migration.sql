-- CreateTable
CREATE TABLE "RoleModuleAccess" (
    "role" "UserRole" NOT NULL,
    "module" TEXT NOT NULL,
    "allowed" BOOLEAN NOT NULL,

    CONSTRAINT "RoleModuleAccess_pkey" PRIMARY KEY ("role","module")
);
