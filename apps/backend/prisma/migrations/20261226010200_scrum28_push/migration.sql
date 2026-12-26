-- CreateTable
CREATE TABLE "push_devices" (
    "token" TEXT NOT NULL,
    "jti" TEXT NOT NULL,
    "stay_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "push_devices_pkey" PRIMARY KEY ("token")
);

-- CreateIndex
CREATE UNIQUE INDEX "push_devices_jti_key" ON "push_devices"("jti");

-- CreateIndex
CREATE INDEX "push_devices_stay_id_idx" ON "push_devices"("stay_id");

-- AddForeignKey
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_stay_id_fkey" FOREIGN KEY ("stay_id") REFERENCES "stays"("id") ON DELETE CASCADE ON UPDATE CASCADE;
