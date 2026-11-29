import type { EditorBlock } from "@/types/workspace";

/**
 * Generates a realistic showcase containing 1 sample for every registered block type
 * in BlockCatalog / EditorBlockType so Admin can test UI & layout in one click.
 */
export function buildAllBlocksShowcase(): EditorBlock[] {
  return [
    {
      id: crypto.randomUUID(),
      type: "heading1",
      text: "Template Uji Semua Blok: Lab Routing OSPF & VLAN",
    },
    {
      id: crypto.randomUUID(),
      type: "paragraph",
      text: "Halaman ini berisi contoh lengkap **seluruh jenis blok editor** untuk menguji tampilan, *tipografi*, serta `kode inline` pada Mode Admin maupun Mode Guest. Setiap blok dapat diedit atau dihapus langsung seperti biasa.",
    },
    {
      id: crypto.randomUUID(),
      type: "heading2",
      text: "1. Blok Dasar & Struktur Teks",
    },
    {
      id: crypto.randomUUID(),
      type: "heading3",
      text: "1.1 Daftar Poin, Daftar Bernomor, Tugas & Kutipan",
    },
    {
      id: crypto.randomUUID(),
      type: "bulletList",
      text: "Topologi multi-area OSPF dengan backbone Area 0\nSegmentasi VLAN 10 (Server) dan VLAN 20 (Client)\nVerifikasi konektivitas end-to-end menggunakan ping dan traceroute",
    },
    {
      id: crypto.randomUUID(),
      type: "orderedList",
      text: "Konfigurasikan alamat IP pada seluruh interface router dan switch\nAktifkan protokol routing OSPF dengan wildcard mask yang tepat\nLakukan pengujian tabel routing dan simpan konfigurasi ke NVRAM",
    },
    {
      id: crypto.randomUUID(),
      type: "todo",
      items: [
        {
          id: crypto.randomUUID(),
          text: "Verifikasi kabel trunk dan status interface (up/up)",
          checked: true,
        },
        {
          id: crypto.randomUUID(),
          text: "Uji pembentukan adjacency OSPF (status FULL/DR)",
          checked: false,
        },
        {
          id: crypto.randomUUID(),
          text: "Dokumentasikan hasil output verifikasi ke halaman materi",
          checked: false,
        },
      ],
    },
    {
      id: crypto.randomUUID(),
      type: "quote",
      text: "Jaringan yang baik dimulai dari perencanaan alokasi IP yang rapi dan dokumentasi topologi yang akurat sebelum mengetik satu baris konfigurasi pun.",
    },
    {
      id: crypto.randomUUID(),
      type: "divider",
    },
    {
      id: crypto.randomUUID(),
      type: "callout",
      icon: "lightbulb",
      calloutTheme: "tips",
      text: "Tips Lab: Selalu pastikan **Router ID** unik pada tiap router OSPF dan gunakan `passive-interface` pada port yang mengarah ke jaringan client.",
    },
    {
      id: crypto.randomUUID(),
      type: "toggle",
      summary: "Penjelasan Detail: Mengapa Wildcard Mask Berbeda dengan Subnet Mask?",
      text: "Pada Cisco IOS, wildcard mask adalah kebalikan bit (inverse) dari subnet mask. Bit 0 berarti oktet harus cocok persis, sedangkan bit 1 berarti boleh bernilai apa saja. Contoh: /24 memiliki subnet mask 255.255.255.0 dan wildcard mask 0.0.0.255.",
      open: true,
    },
    {
      id: crypto.randomUUID(),
      type: "table",
      rows: [
        ["Protokol", "Port / Nomor", "Fungsi Utama"],
        ["OSPF", "IP Protocol 89", "Dynamic link-state interior routing"],
        ["SSH", "TCP 22", "Akses manajemen CLI terenkripsi"],
        ["SNMP", "UDP 161 / 162", "Monitoring kesehatan perangkat jaringan"],
      ],
      colWidths: [140, 160, 290],
    },
    {
      id: crypto.randomUUID(),
      type: "heading2",
      text: "2. Blok Jaringan, Kode & Troubleshooting",
    },
    {
      id: crypto.randomUUID(),
      type: "codeBlock",
      language: "python",
      code: `import subprocess

hosts = ["192.168.10.1", "192.168.10.10", "192.168.20.10"]
for ip in hosts:
    res = subprocess.run(["ping", "-c", "1", "-W", "1", ip], capture_output=True)
    status = "UP" if res.returncode == 0 else "DOWN"
    print(f"{ip:<15} -> {status}")`,
    },
    {
      id: crypto.randomUUID(),
      type: "codeBlock",
      language: "cisco",
      code: `! Konfigurasi OSPF Area 0 pada R1-Core
R1-Core(config)# interface GigabitEthernet0/0
R1-Core(config-if)# ip address 192.168.10.1 255.255.255.0
R1-Core(config-if)# no shutdown
R1-Core(config)# router ospf 10
R1-Core(config-router)# router-id 1.1.1.1
R1-Core(config-router)# network 192.168.10.0 0.0.0.255 area 0`,
    },
    {
      id: crypto.randomUUID(),
      type: "codeBlock",
      language: "mikrotik",
      code: `# Konfigurasi IP Address & NAT Masquerade MikroTik RouterOS
/ip address add address=192.168.10.1/24 interface=ether2 comment="LAN-Gateway"
/ip firewall nat add chain=srcnat out-interface=ether1 action=masquerade
/routing ospf instance add name=ospf-core router-id=1.1.1.1`,
    },
    {
      id: crypto.randomUUID(),
      type: "codeBlock",
      language: "linux",
      code: `# Cek informasi antarmuka jaringan sebagai user biasa
user$ ip addr show
user$ ping -c 4 8.8.8.8

# Konfigurasi sistem & paket sebagai root
root# apt update && apt upgrade -y
root# systemctl status networking`,
    },
    {
      id: crypto.randomUUID(),
      type: "multiPlatformConfig",
      platforms: {
        cisco: `interface GigabitEthernet0/1\n ip address 10.10.10.1 255.255.255.0\n no shutdown`,
        mikrotik: `/ip address add address=10.10.10.1/24 interface=ether2`,
        linux: `sudo ip addr add 10.10.10.1/24 dev eth0\nsudo ip link set eth0 up`,
      },
    },
    {
      id: crypto.randomUUID(),
      type: "ipTable",
      ipTableMode: "ipv4",
      rows: [
        [
          "Perangkat",
          "Interface",
          "IPv4 Address",
          "Subnet Mask / CIDR",
          "Gateway",
          "Keterangan",
        ],
        ["R1-Core", "Gi0/0", "192.168.10.1", "255.255.255.0 (/24)", "-", "Gateway VLAN 10"],
        ["SW-Distribusi", "Vlan10", "192.168.10.2", "255.255.255.0 (/24)", "192.168.10.1", "Manajemen Switch"],
        ["Server-Linux", "ens18", "192.168.10.10", "255.255.255.0 (/24)", "192.168.10.1", "Web & DNS Server"],
        ["PC-Client", "eth0", "192.168.10.50", "255.255.255.0 (/24)", "192.168.10.1", "Workstation Uji"],
      ],
      colWidths: [130, 100, 140, 165, 130, 150],
    },
    {
      id: crypto.randomUUID(),
      type: "diffComparison",
      diffData: {
        syntax: "cisco",
        wrongTitle: "Konfigurasi Salah / Error",
        wrongCode: `router ospf 10\n network 192.168.10.0 255.255.255.0 area 0`,
        wrongNote:
          "Menggunakan subnet mask (255.255.255.0) sebagai wildcard mask membuat router salah mencocokkan oktet network.",
        rightTitle: "Konfigurasi Benar / Solusi",
        rightCode: `router ospf 10\n network 192.168.10.0 0.0.0.255 area 0`,
        rightNote:
          "Gunakan wildcard mask 0.0.0.255 agar seluruh host 192.168.10.0/24 masuk ke Area 0 dengan tepat.",
      },
    },
    {
      id: crypto.randomUUID(),
      type: "diagnosticChecklist",
      diagnosticTitle: "Checklist Troubleshooting Berjenjang (Layer 1 - Layer 4)",
      diagnosticSteps: [
        {
          id: crypto.randomUUID(),
          layer: "Layer 1 Fisik",
          title: "Periksa status kabel UTP/fiber, SFP, serta indikator status port up/up",
          command: "show interfaces status",
        },
        {
          id: crypto.randomUUID(),
          layer: "Layer 2 Data Link",
          title: "Pastikan ID VLAN, mode access/trunk, dan tabel MAC address sesuai",
          command: "show vlan brief",
        },
        {
          id: crypto.randomUUID(),
          layer: "Layer 3 Network",
          title: "Verifikasi alamat IP, subnet mask, neighbor OSPF, dan ping gateway",
          command: "show ip ospf neighbor",
        },
        {
          id: crypto.randomUUID(),
          layer: "Layer 4 Transport",
          title: "Uji port layanan TCP/UDP tujuan dan cek aturan ACL/Firewall",
          command: "ss -tulnp | grep :22",
        },
      ],
    },
    {
      id: crypto.randomUUID(),
      type: "labStep",
      title: "Inisialisasi Alamat IP & Interface Trunk",
      text: "Atur alamat IP pada R1-Core dan aktifkan trunk 802.1Q menuju SW-Distribusi untuk membawa traffic VLAN 10.",
    },
    {
      id: crypto.randomUUID(),
      type: "labStep",
      title: "Aktifkan OSPF & Verifikasi Neighbor",
      text: "Jalankan proses OSPF pada seluruh router inti lalu pastikan adjacency mencapai status FULL.",
    },
    {
      id: crypto.randomUUID(),
      type: "codeBlock",
      language: "output",
      code: `R1-Core# show ip ospf neighbor

Neighbor ID     Pri   State           Dead Time   Address         Interface
2.2.2.2           1   FULL/DR         00:00:34    10.10.10.2      GigabitEthernet0/1

R1-Core# ping 192.168.10.10
!!!!!
Success rate is 100 percent (5/5), round-trip min/avg/max = 1/2/4 ms`,
    },
    {
      id: crypto.randomUUID(),
      type: "codeBlock",
      language: "mermaid",
      title: "Topologi Jaringan Lab OSPF",
      code: `graph LR
  Router_Core["Router Core (R1)"] --> Switch_VLAN["Switch VLAN (SW-Distribusi)"]
  Switch_VLAN --> Server["Server Linux (192.168.10.10)"]
  Switch_VLAN --> Client["PC Client (192.168.10.50)"]`,
    },
    {
      id: crypto.randomUUID(),
      type: "heading2",
      text: "3. Blok Media, Lampiran & Teknis",
    },
    {
      id: crypto.randomUUID(),
      type: "image",
      gridMode: "auto",
      rowHeight: 220,
      width: "100%",
      align: "center",
      caption:
        "Uji tata letak Sejajar Rata Tinggi (Justified Auto-Fit) dengan 3 rasio berbeda tanpa crop",
      src: "/showcase/ratio-square.svg",
      alt: "Contoh Rasio Kotak 400x400",
      images: [
        {
          id: crypto.randomUUID(),
          src: "/showcase/ratio-square.svg",
          alt: "Router Core 400x400",
          caption: "Kotak 1:1 (400x400)",
          width: "100%",
        },
        {
          id: crypto.randomUUID(),
          src: "/showcase/ratio-wide.svg",
          alt: "Topologi Wide 800x350",
          caption: "Wide Banner (800x350)",
          width: "100%",
        },
        {
          id: crypto.randomUUID(),
          src: "/showcase/ratio-portrait.svg",
          alt: "Rack Server Portrait 450x600",
          caption: "Portrait 3:4 (450x600)",
          width: "100%",
        },
      ],
    },
    {
      id: crypto.randomUUID(),
      type: "video",
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      videoOrientation: "landscape",
      align: "center",
      caption: "Contoh embed Video Universal (YouTube 16:9 siap putar)",
    },
    {
      id: crypto.randomUUID(),
      type: "driveAttachment",
      name: "topologi-ospf-lab.pkt",
      size: 2516582,
      mimeType: "application/octet-stream",
      url: "https://example.com/samples/topologi-ospf-lab.pkt",
      description: "File simulasi Cisco Packet Tracer untuk praktikum routing OSPF Area 0",
    },
    {
      id: crypto.randomUUID(),
      type: "asciiArt",
      asciiData: {
        title: "Banner MOTD & Simbol Jaringan",
        mode: "banner",
        size: "md",
        align: "left",
        content: [
          "+================================================+",
          "|   SHANZ CORE ROUTER - LAB OSPF AREA 0          |",
          "|   Akses Terbatas: Hanya Administrator Resmi    |",
          "+================================================+",
          "Simbol Cepat: -> | <-> | [OK] | [ERR] | -> ⇄ ✓ ✗ ⚠ ⚡",
          "Struktur: R1-Core ├── SW-Distribusi └── Server-Linux",
        ].join("\n"),
      },
    },
    {
      id: crypto.randomUUID(),
      type: "bookmark",
      url: "https://www.rfc-editor.org/rfc/rfc2328",
      title: "RFC 2328 - OSPF Version 2 Specification",
      description:
        "Dokumen standar IETF resmi yang mendefinisikan protokol routing Open Shortest Path First (OSPFv2) untuk jaringan IPv4.",
      favicon: "https://www.google.com/s2/favicons?domain=rfc-editor.org&sz=64",
    },
  ];
}
