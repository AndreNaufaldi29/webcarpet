import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    let setting = await prisma.setting.findUnique({
      where: { id: 1 },
    });

    if (!setting) {
      setting = await prisma.setting.create({
        data: {
          id: 1,
          companyName: "Rumah Indah Carpet",
          tagline: "Spesialis Karpet Masjid, Hotel, Kantor & Custom Premium",
          phone: "0821-2128-701",
          whatsapp: "08212128701",
          email: "rumahindahkarpet1@gmail.com",
          address: "Jl. Raya Taman No. 45, Sidoarjo, Jawa Timur (Dekat Bundaran Waru)",
          workingHours: "Senin - Sabtu: 08:00 - 17:00 WIB (Minggu Libur/Perjanjian)",
          description:
            "Rumah Indah Carpet adalah produsen dan distributor karpet terkemuka di Indonesia yang melayani penjualan, pembuatan motif custom, hingga jasa pemasangan bergaransi untuk masjid, hotel, kantor, dan residensial.",
          instagram: "https://instagram.com/rumahindahcarpet",
          facebook: "https://facebook.com/rumahindahcarpet",
          tiktok: "https://tiktok.com/@rumahindahcarpet",
          youtube: "https://youtube.com/@rumahindahcarpet",
          mapsUrl: "https://maps.google.com/?q=Rumah+Indah+Carpet+Sidoarjo",
          metaTitle: "Rumah Indah Carpet - Produsen & Toko Karpet Masjid & Hotel Premium Sidoarjo Surabaya",
          metaDescription:
            "Pusat karpet masjid, karpet hotel, karpet kantor, dan karpet custom berkualitas tinggi dengan harga distributor langsung. Gratis konsultasi & pemasangan rapi bergaransi.",
          metaKeywords:
            "karpet masjid, karpet hotel, karpet kantor, karpet custom, rumah indah carpet, karpet sidoarjo, karpet surabaya",
          metaAuthor: "Rumah Indah Carpet Indonesia",
          ogImage: "https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200",
          canonicalUrl: "https://rumahindahcarpet.co.id",
          robotsIndex: "index, follow",
          promoActive: true,
          promoText: "🎉 Dapatkan Diskon Spesial Karpet Masjid & Free Obras dari Rumah Indah Carpet! Hubungi Kami Sekarang.",
          promoLink: "https://wa.me/628212128701",
          surveyActive: true,
          surveyBadge: "LAYANAN SURVEI & KONSULTASI GRATIS",
          surveyTitle: "Ingin Tim Kami Datang Langsung ke Lokasi Anda?",
          surveyDescription:
            "Dapatkan layanan ukur lokasi presisi, estimasi kebutuhan karpet, dan bawa ratusan sampel bahan langsung ke masjid, kantor, atau kediaman Anda di seluruh Jawa Timur.",
          surveyButtonText: "Jadwalkan Survei Sekarang",
          surveyWhatsapp: "08212128701",
          surveyMessage:
            "Halo Rumah Indah Carpet, saya ingin mengajukan jadwal survei lokasi dan konsultasi sampel karpet.",
        },
      });
    }

    return NextResponse.json(
      { success: true, data: setting },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("Error fetching settings:", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil pengaturan website" },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const {
      companyName,
      tagline,
      phone,
      whatsapp,
      email,
      address,
      workingHours,
      description,
      instagram,
      facebook,
      tiktok,
      youtube,
      mapsUrl,
      metaTitle,
      metaDescription,
      metaKeywords,
      metaAuthor,
      ogImage,
      canonicalUrl,
      robotsIndex,
      promoActive,
      promoText,
      promoLink,
      surveyActive,
      surveyBadge,
      surveyTitle,
      surveyDescription,
      surveyButtonText,
      surveyWhatsapp,
      surveyMessage,
    } = body;

    const isPromoActive =
      promoActive === true || promoActive === "true";
    const isSurveyActive =
      surveyActive === true || surveyActive === "true";

    const setting = await prisma.setting.upsert({
      where: { id: 1 },
      update: {
        companyName,
        tagline,
        phone,
        whatsapp,
        email,
        address,
        workingHours,
        description,
        instagram,
        facebook,
        tiktok,
        youtube,
        mapsUrl,
        metaTitle,
        metaDescription,
        metaKeywords,
        metaAuthor,
        ogImage,
        canonicalUrl,
        robotsIndex,
        promoActive: isPromoActive,
        promoText,
        promoLink,
        surveyActive: isSurveyActive,
        surveyBadge,
        surveyTitle,
        surveyDescription,
        surveyButtonText,
        surveyWhatsapp,
        surveyMessage,
      },
      create: {
        id: 1,
        companyName: companyName || "Rumah Indah Carpet",
        tagline,
        phone,
        whatsapp,
        email,
        address,
        workingHours,
        description,
        instagram,
        facebook,
        tiktok,
        youtube,
        mapsUrl,
        metaTitle,
        metaDescription,
        metaKeywords,
        metaAuthor,
        ogImage,
        canonicalUrl,
        robotsIndex,
        promoActive: isPromoActive,
        promoText,
        promoLink,
        surveyActive: isSurveyActive,
        surveyBadge,
        surveyTitle,
        surveyDescription,
        surveyButtonText,
        surveyWhatsapp,
        surveyMessage,
      },
    });

    try {
      revalidatePath("/", "layout");
    } catch (e) {
      console.warn("Revalidate settings save warning:", e);
    }

    return NextResponse.json({ success: true, data: setting });
  } catch (error) {
    console.error("Error saving settings:", error);
    return NextResponse.json(
      { success: false, error: "Gagal menyimpan pengaturan" },
      { status: 500 }
    );
  }
}

export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    const type = searchParams.get("type");

    if (type === "seo") {
      const setting = await prisma.setting.upsert({
        where: { id: 1 },
        update: {
          metaTitle: "",
          metaDescription: "",
          metaKeywords: "",
          ogImage: "",
          canonicalUrl: "",
          robotsIndex: "index, follow",
        },
        create: {
          id: 1,
          companyName: "Rumah Indah Carpet",
          metaTitle: "",
          metaDescription: "",
          metaKeywords: "",
          ogImage: "",
          canonicalUrl: "",
          robotsIndex: "index, follow",
        },
      });

      try {
        revalidatePath("/", "layout");
      } catch (e) {
        console.warn("Revalidate settings delete warning:", e);
      }

      return NextResponse.json({
        success: true,
        message: "Data SEO & Metadata Google berhasil dihapus",
        data: setting,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting settings:", error);
    return NextResponse.json(
      { success: false, error: "Gagal menghapus data SEO & Metadata" },
      { status: 500 }
    );
  }
}
