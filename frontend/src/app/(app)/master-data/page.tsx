"use client";

import { PageHeader } from "@/components/shared/page-header";
import { RequireRole } from "@/components/shared/require-role";
import { ROLES } from "@/lib/permissions";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NamedEntityManager } from "@/components/master-data/named-entity-manager";
import { LanguageManager } from "@/components/master-data/language-manager";

function MasterDataContent() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Master Data"
        description="Kelola data referensi yang digunakan di seluruh aplikasi ATLAS."
      />

      <Card>
        <CardHeader>
          <CardTitle>Data Referensi</CardTitle>
          <CardDescription>
            Perubahan di sini akan langsung memengaruhi pilihan pada formulir
            Upload, Repository, dan halaman lainnya.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="categories">
            <TabsList>
              <TabsTrigger value="categories">Kategori</TabsTrigger>
              <TabsTrigger value="types">Jenis Dokumen</TabsTrigger>
              <TabsTrigger value="languages">Bahasa</TabsTrigger>
              <TabsTrigger value="departments">Departemen</TabsTrigger>
            </TabsList>
            <TabsContent value="categories" className="pt-4">
              <NamedEntityManager
                endpoint="/master-data/categories"
                label="Kategori"
              />
            </TabsContent>
            <TabsContent value="types" className="pt-4">
              <NamedEntityManager
                endpoint="/master-data/document-types"
                label="Jenis Dokumen"
              />
            </TabsContent>
            <TabsContent value="languages" className="pt-4">
              <LanguageManager />
            </TabsContent>
            <TabsContent value="departments" className="pt-4">
              <NamedEntityManager
                endpoint="/master-data/departments"
                label="Departemen"
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}

export default function MasterDataPage() {
  return (
    <RequireRole roles={[ROLES.ADMIN]}>
      <MasterDataContent />
    </RequireRole>
  );
}
