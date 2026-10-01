# BAB 4.2 Arsitektur Baseline Monolithic

Dokumen ini merangkum analisis arsitektural dari *baseline* Monolithic pada aplikasi *frontend* e-commerce "Cheerfully". Keseluruhan penjelasan berfokus secara eksklusif pada arsitektur *frontend*, dengan mengasumsikan layanan *backend* dan basis data eksternal sebagai sistem *black-box*.

## 1. Struktur Aplikasi (Application Structure)

Sistem basis kode *frontend* ini dikembangkan menggunakan kerangka kerja Next.js 16 dengan paradigma *App Router*. Struktur internal dirancang secara sistematis untuk mencegah kopling yang berlebihan (*tight coupling*). Berikut adalah pemetaan hierarkis dari direktori utama `src/`:

```text
src/
├── app/                              # Lapisan Perutean & Entri Halaman
│   ├── api/
│   │   └── auth/                     # Rute internal NextAuth (Endpoint OAuth)
│   ├── [locale]/                     # Parameter dinamis lokalisasi (i18n)
│   │   ├── (public)/                 # Route Group: Halaman yang dapat diakses publik (Shop, Blog)
│   │   └── admin/                    # Route Group: Halaman khusus administrator
│   └── layout.tsx                    # Struktur HTML Root dan Global Providers
├── domains/                          # Lapisan Logika Bisnis (Modular Monolith)
│   ├── admin/                        # Panel manajerial (produk, pesanan, dll)
│   ├── auth/                         # Autentikasi dan sesi pengguna
│   ├── content/                      # Konten statis, Blog, FAQ, Testimoni
│   ├── operations/                   # Operasional inventori dan pemrosesan pesanan
│   ├── shop/                         # Etalase produk, katalog, dan fungsi keranjang
│   ├── support/                      # Layanan bantuan, kontak, dan pesan
│   └── user/                         # Manajemen profil dan riwayat pesanan pengguna
├── i18n/                             # Konfigurasi Internasionalisasi (Kamus Bahasa)
│   └── messages/                     
├── shared/                           # Komponen Lintas-Domain & Utilitas
│   ├── components/                   # UI modular yang tidak terikat pada satu domain spesifik
│   ├── constants/                    # Nilai tetapan global (Environment/Keys)
│   ├── hooks/                        # React Hooks yang bersifat agnostik
│   ├── lib/                          # Pustaka utilitas (Axios interceptor, formater)
│   └── styles/                       # Variabel CSS dan gaya global
├── auth.ts                           # Konfigurasi sesi dan integrasi NextAuth v5
└── middleware.ts                     # Interseptor rute untuk proteksi sesi dan bahasa
```

### Penjelasan Fungsional Lapisan Direktori
*   **Direktori `app/` (Routing Layer):** Lapisan ini bertugas secara spesifik sebagai pengontrol rute (*router*). Tidak ada logika bisnis inti yang ditulis secara langsung di sini. Rute direpresentasikan oleh folder, dan komponen akhir yang akan dirender (halaman UI) dikelompokkan ke dalam *Route Groups* untuk mempertahankan struktur *layout* yang berbeda (seperti perbedaan *layout* publik dan *layout* panel admin).
*   **Direktori `domains/` (Business Logic Layer):** Ini adalah inti dari paradigma *Modular Monolith*. Logika bisnis tidak dikelompokkan berdasarkan tipe teknisnya (seperti memisahkan semua *services* di satu folder dan semua *components* di folder lain). Alih-alih, kode dipisahkan berdasarkan batasan fungsional (Domain-Driven). Masing-masing domain seperti `shop` atau `auth` bersifat otonom; memiliki tipe datanya sendiri, antarmuka pengguna sendiri, dan pengelola pertukaran data API sendiri. 
*   **Direktori `shared/` (Cross-Cutting Concerns):** Lapisan utilitas umum. Semua desain *button*, *input*, gaya CSS global, serta interseptor HTTP (seperti Axios) diletakkan di sini agar domain-domain dapat saling membagikan antarmuka UI dasar tanpa melanggar batasan arsitektur (mencegah impor sirkular antar-domain).

---

## 2. Arsitektur Modular Monolithic

Aplikasi *frontend* ini diimplementasikan menggunakan paradigma **Modular Monolith**. Secara kompilasi dan distribusi operasi (*deployment*), sistem ini berupa satu artefak komputasi tunggal (monolitik). Tidak ada pembagian *server frontend* independen seperti pada konsep *Micro-Frontend*. Semua halaman dijalankan di bawah satu *port* dan satu siklus instansi proses Node.js/Next.js.

Namun secara rekayasa perangkat lunak, sistem internal ini mempertahankan kemandirian tingkat tinggi:
*   **Domain Segregation:** Setiap entitas bisnis dikurung dalam domainnya sendiri (`src/domains/*`). Jika terjadi kegagalan atau modifikasi pada fitur keranjang belanja (`shop`), hal tersebut tidak akan menyebabkan perubahan struktural pada fitur pengaturan konten (`content`).
*   **Global State Management:** Karena dijalankan dalam satu memori peramban (*browser memory*), domain-domain ini dijahit menggunakan arsitektur Manajemen State Global:
    *   **Zustand** digunakan untuk mengelola status presisten pada klien (seperti *Cart Store* dan *Wishlist Store*) yang dapat direfleksikan ke berbagai *UI header* tanpa memedulikan batas domain.
    *   **NextAuth.js** bertindak sebagai *Provider* sesi terpusat, menginisialisasi status autentikasi di *Root Layout* (`app/layout.tsx`), yang pada gilirannya memberikan token otorisasi ke seluruh domain yang meminta akses ke API eksternal.

Paradigma Modular Monolith ini dipilih untuk memberikan kohesi struktur yang menyerupai *Micro-Frontend*, namun mempertahankan kesederhanaan integrasi dan performa *build* (waktu kompilasi) layaknya aplikasi *Single Page Application* tingkat korporat.

---

## 3. Tahap Persiapan & Standardisasi (Preparation & Standardization)

Repositori `C:\SKRIPSI\CODE\Monolith` ini merupakan hasil ekstraksi dari basis kode asli aplikasi *e-commerce* "Cheerfully" milik klien. Sebelum digunakan sebagai variabel kontrol (*baseline*) dalam pengujian skripsi, repositori ini telah melalui tahap persiapan dan standardisasi lingkungan guna menjamin validitas metrik pengujian:

1.  **Isolasi Konfigurasi Lingkungan:** Menghapus berkas instruksi internal pengembangan (*development tools*) seperti `AGENTS.md` dan `CLAUDE.md` agar tidak mendistorsi kalkulasi ukuran *bundle* statis, memastikan hanya *source code* murni aplikasi yang akan dikompilasi.
2.  **Hardening Next.js Configuration (`next.config.ts`):** 
    *   Menerapkan *React Strict Mode* (`reactStrictMode: true`) agar kerangka kerja mengaktifkan verifikasi deteksi mutasi efek samping secara ketat pada saat kompilasi.
    *   Mengamankan transmisi HTTP dengan menonaktifkan properti bawaan kerangka kerja (`poweredByHeader: false`) guna mensimulasikan lingkungan keamanan standar produksi.
3.  **Integritas Struktural Kode:** Selama proses persiapan ini, **sama sekali tidak ada modifikasi yang dilakukan pada kode sumber, struktur perutean (*routing*), logika komponen, maupun mekanisme *state management***. Hal ini dikarenakan arsitektur bawaan (*default*) dari aplikasi Cheerfully memang sudah mengadopsi pola *Modular Monolith*. Repositori ini murni dipertahankan keasliannya agar representatif terhadap sistem perangkat lunak komersial di dunia nyata.

---

## 4. Kondisi Akhir Baseline (Final Baseline Condition)

Modifikasi yang dilakukan hanya sebatas pada tahap penyesuaian lingkungan pengujian (*environment setup*), tanpa menyentuh abstraksi *routing* ataupun merombak alur logika interaksi pengguna (UI/UX) dan koneksi jaringan *backend*. Pada fase akhir ini, aplikasi *Monolith* bawaan Cheerfully telah terisolasi sepenuhnya dan beroperasi dalam kondisi stabil layaknya *production-ready*.

Konfigurasi murni ini sah dan sangat representatif untuk diangkat sebagai **Variabel Kontrol (Control Variable)**. Seluruh ukuran metrik teknis penelitian (meliputi waktu kompilasi `npm run build`, *Time to Interactive*, ukuran *bundle JS*, hingga kompleksitas ketergantungan antar modul) akan diukur langsung dari repositori ini. Hasil tersebut kemudian akan dikomparasi secara obyektif dengan arsitektur *Micro-Frontend* yang dibangun dari nol pada tahapan penelitian berikutnya.

---

## 5. Diagram Arsitektur & Sekuensial Frontend

> **Catatan Akademis:** Diagram berikut merepresentasikan pola struktural khusus *Frontend*. Layanan *backend*, *database*, serta utilitas *cloud* direpresentasikan secara konseptual sebagai entitas luar (eksternal) dan tidak menjadi subjek analisis diagram ini.

### 5.1. Diagram Arsitektur Internal Frontend

Diagram ini memvisualisasikan bagaimana Next.js mengonfigurasi perutean klien-server dan mendistribusikan sesi global ke dalam domain fungsional (Modular).

```mermaid
flowchart TD
    Browser[Web Browser / Client]
    
    subgraph FrontendApp [Next.js Modular Monolith Frontend]
        direction TB
        
        subgraph RoutingLayer [App Router Layer]
            Middleware[Next.js Middleware\nProteksi Rute & Resolusi i18n]
            AppRoutePublic[Rute Publik\n/shop, /blog, /cart]
            AppRouteAdmin[Rute Administratif\n/admin/*]
        end
        
        subgraph GlobalState [Global Providers & State Management]
            NextAuth[NextAuth.js\nSession Provider]
            NextIntl[Next-Intl\nTranslation Dictionary]
            Zustand[Zustand Stores\nGlobal UI State]
        end
        
        subgraph DomainModules [Domain Logic Modules]
            direction LR
            DomainAuth[Auth]
            DomainShop[Shop]
            DomainUser[User]
            DomainContent[Content]
            DomainAdmin[Admin & Ops]
        end
        
        subgraph SharedLayer [Shared Utilities]
            UIComponents[Shared UI Components]
            APIFetcher[HTTP API Fetcher / Interceptors]
        end
    end
    
    BackendAPI[(Eksternal\nREST Backend API)]
    
    %% Aliran Eksekusi Arsitektural
    Browser <-->|HTTP GET/POST| Middleware
    Middleware -->|Route Passthrough| AppRoutePublic
    Middleware -->|JWT Validation| AppRouteAdmin
    
    AppRoutePublic -->|Mounts Provider| GlobalState
    AppRouteAdmin -->|Mounts Provider| GlobalState
    
    AppRoutePublic -->|Component Render| DomainModules
    AppRouteAdmin -->|Component Render| DomainModules
    
    GlobalState -->|State Consumption| SharedLayer
    DomainModules -->|Module Resolution| SharedLayer
    
    subgraph BackendSys [Backend]
        ExpressAPI[Express REST API]
    end
    DB[(Database)]
    
    SharedLayer -->|HTTP Request| ExpressAPI
    ExpressAPI -->|JSON Response Payload| SharedLayer
    
    ExpressAPI -->|SQL Query| DB
    DB -->|Query Result| ExpressAPI
```

#### Penjelasan Alur Arsitektur (Architecture Flow Narrative)
Untuk memudahkan penulisan narasi tesis, berikut adalah penjelasan logis dari alur eksekusi pada diagram di atas:

1. **Fase Permintaan & Intersepsi (Middleware):** Segala bentuk permintaan (*HTTP Request*) dari **Web Browser** akan diterima terlebih dahulu oleh **Middleware**. Middleware bertindak sebagai "penjaga gerbang" yang akan meneruskan rute secara langsung (*Route Passthrough*) untuk halaman publik, atau melakukan validasi otorisasi (*JWT Validation*) jika pengguna mencoba mengakses rute administratif.
2. **Fase Inisiasi & Provider (App Router & Global State):** Setelah diizinkan lewat, **App Route** yang bersangkutan akan dieksekusi. Tugas krusial lapisan ini adalah memasang (*Mount Provider*) **Global Providers & State Management** (seperti *NextAuth* untuk sesi dan *Next-Intl* untuk bahasa) agar status global ini tersedia untuk seluruh anak komponen di bawahnya.
3. **Fase Komposisi Modul (Domain Logic Modules):** Setelah inisiasi status selesai, Rute akan merender antarmuka utama dengan memanggil **Domain Logic Modules** (modul spesifik seperti *Shop*, *Auth*, *Admin*). Setiap modul beroperasi secara mandiri, tetapi diizinkan untuk membaca status aplikasi (*State Consumption*) dari *Global State*.
4. **Fase Eksekusi Bersama (Shared Utilities):** Ketika modul domain membutuhkan tata letak komponen dasar (misal: tombol, input) atau fungsi komunikasi HTTP, modul tersebut akan mengakses **Shared Utilities** (*Module Resolution*). Lapisan ini mencegah terjadinya duplikasi kode di antara domain-domain yang berbeda.
5. **Fase Komunikasi Eksternal (Backend & Database):** Untuk transaksi data dinamis, *HTTP API Fetcher* yang berada di dalam *Shared Utilities* akan melontarkan permintaan (*HTTP Request*) menuju sistem **Backend (Express REST API)**. Backend tersebut mengeksekusi kueri ke **Database**, dan akhirnya mengembalikan data dalam bentuk **JSON Response Payload** ke aplikasi *Frontend* untuk ditampilkan.

### 5.2. Diagram Sekuensial Siklus Pengambilan Data Frontend

Diagram sekuensial ini merinci alur eksekusi komponen *frontend* secara internal saat sebuah halaman dirender dan mengambil data dinamis tanpa memecah status aplikasi.

```mermaid
sequenceDiagram
    autonumber
    actor User as Pengguna
    
    box rgba(255, 255, 200, 0.3) Frontend Monolithic Application
    participant NextRouter@{ "type": "boundary" } as Next.js App Router
    participant DomainUI@{ "type": "entity" } as Domain Client Component
    participant DomainSvc@{ "type": "control" } as Domain API Service
    participant SharedFetch@{ "type": "control" } as Shared API Fetcher
    end
    
    box rgba(200, 200, 255, 0.3) Backend System
    participant BackendAPI as Express REST API
    end
    
    User->>NextRouter: Mengakses halaman aplikasi
    NextRouter->>NextRouter: Resolusi rute komponen
    NextRouter-->>User: Mengirim kerangka HTML Statis
    
    Note over User, DomainUI: Fase Interaksi dan Eksekusi Klien
    User->>DomainUI: Berinteraksi dengan antarmuka
    
    DomainUI->>DomainSvc: Meminta data spesifik domain
    DomainSvc->>SharedFetch: Menyiapkan HTTP request
    
    SharedFetch->>BackendAPI: Melakukan HTTP Request
    BackendAPI->>BackendAPI: Memproses request
    BackendAPI-->>SharedFetch: Mengembalikan HTTP Response
    
    SharedFetch-->>DomainSvc: Ekstraksi data respons
    DomainSvc-->>DomainUI: Memetakan data ke model domain
    
    DomainUI->>DomainUI: Memperbarui state komponen
    DomainUI-->>User: Me-render ulang tampilan data
```

#### Penjelasan Siklus Pengambilan Data Frontend

Berikut adalah penjelasan logis dari alur eksekusi komputasi di atas, yang berfokus pada aliran kontrol (*control flow*) arsitektur *Monolithic Frontend*:

1. **Inisialisasi Halaman (Initial Load):** Siklus dimulai ketika **Pengguna** mengakses halaman aplikasi. Permintaan ini ditangkap oleh lapisan *Boundary* yaitu **Next.js App Router** yang melakukan resolusi rute dan mengembalikan kerangka HTML statis, memungkinkan antarmuka termuat dengan cepat.
2. **Interaksi Klien (Client Interaction):** Setelah terhidrasi (*hydrated*), **Pengguna** dapat berinteraksi secara dinamis. Perubahan ini diterima oleh antarmuka visual yang diwakili oleh entitas **Domain Client Component**.
3. **Pendelegasian Layanan (Service Delegation):** Untuk menjaga batas pemisahan kepedulian (*separation of concerns*), komponen UI tidak melakukan panggilan *network* secara langsung. Ia mendelegasikan perintah pengambilan data spesifik kepada **Domain API Service** (bertindak sebagai pengontrol logika domain).
4. **Eksekusi Jaringan (Network Execution):** *Domain API Service* mempersiapkan parameter yang dibutuhkan, lalu menginstruksikan utilitas terpusat **Shared API Fetcher**. *Fetcher* inilah yang merakit detail spesifikasi teknis jaringan lalu melontarkan *HTTP Request* ke **Express REST API** di dalam sistem *Backend*.
5. **Pemrosesan Backend (Backend Processing):** API mengeksekusi logika bisnis eksternal tersebut dan mengembalikan data yang diformat sebagai *HTTP Response* ke sistem *Frontend*.
6. **Resolusi dan Render Ulang (Resolution & Re-rendering):** Setelah data respons sampai di *Shared API Fetcher*, ia diserahkan kembali kepada *Domain API Service* untuk dipetakan (*mapped*) menjadi model domain. Data final diterima oleh *Domain Client Component* yang memicu pembaruan status lokal (*state mutation*) dan akhirnya merender ulang tampilan bagi **Pengguna**.

---

## 6. Bukti Implementasi Routing Modular Monolith

Untuk memvalidasi konsep arsitektur **Domain-Modular Monolith** yang telah dijabarkan pada diagram di atas, berikut adalah kutipan kode aktual dari file *routing* halaman Toko (*Shop*). 

Kode ini membuktikan bahwa *Route* di dalam direktori `app/` (lapisan antarmuka) murni bertindak sebagai orkestrator yang mengonsumsi modul-modul logika dari dalam kapsul domain (`@/domains/shop`), tanpa mendefinisikan logika jaringan maupun komponen UI-nya sendiri secara absolut.

**Kode Program 4.1:** Implementasi *Routing* pada Halaman *Shop*
*(Lokasi File Aktual: `src/app/[locale]/(public)/shop/page.tsx`)*

**Tabel 4.1:** Bukti Implementasi *Routing* Modular pada Halaman *Shop*

| Baris | Kode Sumber (`src/app/[locale]/(public)/shop/page.tsx`) |
| :---: | :--- |
| 1 | `'use client';` |
| 2 | |
| 3 | `// 1. Impor komponen antarmuka dan API secara ketat dari modul domain` |
| 4 | `import { shopApi, ProductGrid, FilterSidebar } from '@/domains/shop';` |
| 5 | |
| 6 | `export default function ShopPage() {` |
| 7 | `  // 2. Pendelegasian interaksi jaringan ke Domain Service` |
| 8 | `  const fetchProducts = async (filters) => {` |
| 9 | `    const response = await shopApi.getProducts(filters);` |
| 10| `  };` |
| 11| |
| 12| `  // 3. Orkestrasi visual murni tanpa penulisan komponen UI secara bawaan` |
| 13| `  return (` |
| 14| `    <div className="layout">` |
| 15| `      <FilterSidebar onFilterChange={...} />` |
| 16| `      <ProductGrid products={...} />` |
| 17| `    </div>` |
| 18| `  );` |
| 19| `}` |

*(Catatan Penulis: Potongan kode di atas telah direduksi untuk hanya menampilkan alur logika utama. Konfigurasi state dan gaya CSS disembunyikan untuk menjaga fokus pada arsitektur komponen).*

#### Narasi Penjelasan Kode

Kutipan kode di atas menunjukkan bahwa kerangka rute (*Next.js App Router*) kehilangan peran tradisionalnya sebagai wadah logika terintegrasi. Hal ini dibuktikan melalui:
1. **Pemusatan Domain (*Domain Centric*):** Komponen `ShopPage` mengimpor tipe antarmuka data (`Product`), modul fungsional pemanggilan API (`shopApi`), hingga komponen antarmuka mandiri (`ProductGrid` dan `FilterSidebar`) secara ketat dari *path* internal `@/domains/shop`.
2. **Pendelegasian Aksi (*Action Delegation*):** Logika pengambilan data (`fetchProducts`) dikendalikan secara lokal, namun interaksi jaringan sesungguhnya tetap diserahkan kepada fungsi di dalam domain (`shopApi.getProducts`), bukan menggunakan sintaksis jaringan langsung di dalam file *routing*.
3. **Orkestrasi Visual:** Fungsi `return` JSX hanya menyusun tata letak (*layouting*) spasial untuk merangkai komponen-komponen murni dari domain, sehingga menjamin fleksibilitas penuh pada struktur tampilan independen.
