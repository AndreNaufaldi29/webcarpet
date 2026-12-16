"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Sidebar from "@/components/admin/Sidebar";
import AdminHeader from "@/components/admin/AdminHeader";
import {
  getStoredProducts,
  saveProducts,
  subscribeProducts,
  addProduct,
  updateProduct,
  deleteProduct,
  toggleProductStatus,
  duplicateProduct,
} from "@/lib/productStore";
import {
  getStoredCategories,
  subscribeCategories,
  syncCategoriesFromDatabase,
} from "@/lib/categoryStore";
import { compressImageToDataUrl } from "@/lib/imageUpload";

import {
  Search,
  Plus,
  Package,
  CheckCircle2,
  AlertTriangle,
  MoreVertical,
  Pencil,
  Trash2,
  Bell,
  Menu,
  X,
  ExternalLink,
  Copy,
  ToggleLeft,
  ToggleRight,
  Download,
  Upload,
  Image as ImageIcon,
  CheckCircle,
  Layers,
  Star,
} from "lucide-react";

export default function ProductsPage() {
  /* =====================================================
     SIDEBAR STATE
  ===================================================== */
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  /* =====================================================
     PRODUCT STATE & SUBSCRIPTION
  ===================================================== */
  const [products, setProducts] = useState([]);
  const [categoriesList, setCategoriesList] = useState([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Semua Kategori");
  const [statusFilter, setStatusFilter] = useState("Semua Status");

  // Dropdown menu state
  const [activeDropdownId, setActiveDropdownId] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState("");

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 3500);
  };

  // Form State
  const initialFormState = {
    name: "",
    category: "Karpet Masjid",
    status: "Aktif",
    rating: 5,
    description: "",
    images: [],
    isFeatured: false,
    isNew: false,
    material: "Polypropylene Premium",
    thickness: "12 mm",
    color: "Maroon / Hijau",
    warranty: "1 Tahun",
    size: "Custom Sesuai Ruangan",
  };

  const [formData, setFormData] = useState(initialFormState);
  const [newImageUrl, setNewImageUrl] = useState("");

  const fetchProductsFromDB = async (showNotification = false) => {
    setIsSyncing(true);
    try {
      // Sync products
      const res = await fetch("/api/products", { cache: "no-store" });
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setProducts(json.data);
        saveProducts(json.data);
      }

      // Also sync categories from DB (force fresh so counts & newly added categories stay synced)
      const dbCategories = await syncCategoriesFromDatabase(true);
      if (Array.isArray(dbCategories)) {
        setCategoriesList(dbCategories);
      }

      if (showNotification) {
        showToast("Data produk & kategori berhasil disinkronkan dari Database Prisma!");
      }
    } catch (err) {
      console.warn("Gagal sinkron database produk & kategori:", err);
      if (showNotification) {
        showToast("Koneksi database gagal, menampilkan cache lokal.");
      }
    } finally {
      setIsSyncing(false);
    }
  };

  // Load products & categories and listen to real-time store updates
  useEffect(() => {
    setProducts(getStoredProducts());
    setCategoriesList(getStoredCategories());
    fetchProductsFromDB(false);

    const unsubProducts = subscribeProducts((updated) => {
      setProducts(updated);
    });

    const unsubCategories = subscribeCategories((updated) => {
      setCategoriesList(updated);
    });

    return () => {
      unsubProducts();
      unsubCategories();
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (!e.target.closest(".more-button-container")) {
        setActiveDropdownId(null);
      }
    };
    window.addEventListener("click", handleOutsideClick);
    return () => window.removeEventListener("click", handleOutsideClick);
  }, []);

  /* =====================================================
     HANDLERS FOR MODALS & ACTIONS
  ===================================================== */
  const handleOpenAdd = () => {
    setFormData(initialFormState);
    setNewImageUrl("");
    setShowAddModal(true);
  };

  const handleOpenEdit = (product) => {
    setSelectedProduct(product);
    const resolvedImages =
      Array.isArray(product.images) && product.images.length > 0
        ? [...product.images]
        : product.image
        ? [product.image]
        : [];

    setFormData({
      name: product.name || "",
      category: product.category || "Karpet Masjid",
      status: product.status || "Aktif",
      rating: product.rating || 5,
      description: product.description || "",
      images: resolvedImages,
      isFeatured: Boolean(product.isFeatured),
      isNew: Boolean(product.isNew),
      material: product.specifications?.Material || "Polypropylene Premium",
      thickness: product.specifications?.Ketebalan || "12 mm",
      color: product.specifications?.Warna || "Maroon / Hijau",
      warranty: product.specifications?.Garansi || "1 Tahun",
      size: product.specifications?.Ukuran || "Custom Sesuai Ruangan",
    });
    setNewImageUrl("");
    setShowEditModal(true);
    setActiveDropdownId(null);
  };

  const handleOpenDelete = (product) => {
    setSelectedProduct(product);
    setShowDeleteModal(true);
    setActiveDropdownId(null);
  };

  const handleToggleStatus = async (product) => {
    try {
      await toggleProductStatus(product.id);
      const nextStatus = product.status === "Aktif" ? "Nonaktif" : "Aktif";
      showToast(`Status produk "${product.name}" diubah menjadi ${nextStatus}!`);
    } catch (err) {
      showToast(err?.message || "Gagal mengubah status produk di database.");
    }
    setActiveDropdownId(null);
  };

  const handleImageFileUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    e.target.value = "";

    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        showToast(`File ${file.name} bukan format gambar yang didukung.`);
        continue;
      }
      if (file.size > 25 * 1024 * 1024) {
        showToast(`File ${file.name} melebihi batas 25MB`);
        continue;
      }
      try {
        const dataUrl = await compressImageToDataUrl(file, {
          maxWidth: 1280,
          maxHeight: 1280,
          quality: 0.82,
          maxBytes: 280 * 1024,
        });
        if (dataUrl) {
          setFormData((prev) => {
            const currentList = Array.isArray(prev.images) ? prev.images : [];
            if (!currentList.includes(dataUrl)) {
              return { ...prev, images: [...currentList, dataUrl] };
            }
            return prev;
          });
        }
      } catch (err) {
        showToast(`Gagal memproses foto ${file.name}.`);
      }
    }
  };

  const handleAddImageUrl = () => {
    if (!newImageUrl.trim()) return;
    const url = newImageUrl.trim();
    setFormData((prev) => {
      const currentList = Array.isArray(prev.images) ? prev.images : [];
      if (!currentList.includes(url)) {
        return { ...prev, images: [...currentList, url] };
      }
      return prev;
    });
    setNewImageUrl("");
  };

  const handleRemoveImage = (indexToRemove) => {
    setFormData((prev) => {
      const currentList = Array.isArray(prev.images) ? [...prev.images] : [];
      currentList.splice(indexToRemove, 1);
      return { ...prev, images: currentList };
    });
  };

  const handleSetCoverImage = (imgUrl) => {
    setFormData((prev) => {
      const currentList = Array.isArray(prev.images) ? [...prev.images] : [];
      const filtered = currentList.filter((item) => item !== imgUrl);
      return { ...prev, images: [imgUrl, ...filtered] };
    });
    showToast("Foto utama (cover) berhasil diperbarui!");
  };

  /* =====================================================
     SAVE NEW PRODUCT
  ===================================================== */
  const handleSaveNew = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      showToast("Nama produk wajib diisi!");
      return;
    }

    const finalImages =
      Array.isArray(formData.images) && formData.images.length > 0
        ? formData.images
        : ["https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200"];

    try {
      const newProd = await addProduct({
        name: formData.name,
        category: formData.category,
        stock: 10,
        status: formData.status,
        rating: Number(formData.rating) || 5,
        description: formData.description,
        images: finalImages,
        isFeatured: Boolean(formData.isFeatured),
        isNew: Boolean(formData.isNew),
        specifications: {
          Material: formData.material,
          Ketebalan: formData.thickness,
          Warna: formData.color,
          Garansi: formData.warranty,
          Ukuran: formData.size,
        },
      });

      const dbCategories = await syncCategoriesFromDatabase(true);
      if (Array.isArray(dbCategories)) {
        setCategoriesList(dbCategories);
      }

      setShowAddModal(false);
      showToast(`Produk "${newProd.name}" berhasil disimpan ke Database!`);
    } catch (err) {
      showToast(err?.message || "Gagal menyimpan produk ke Database. Coba lagi.");
    }
  };

  /* =====================================================
     SAVE EDIT PRODUCT
  ===================================================== */
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!selectedProduct || !formData.name.trim()) return;

    const finalImages =
      Array.isArray(formData.images) && formData.images.length > 0
        ? formData.images
        : selectedProduct.images?.length > 0
        ? selectedProduct.images
        : ["https://images.unsplash.com/photo-1513694203232-719a280e022f?w=1200"];

    try {
      await updateProduct(selectedProduct.id, {
        name: formData.name,
        category: formData.category,
        stock: selectedProduct.stock !== undefined ? selectedProduct.stock : 10,
        status: formData.status,
        rating: Number(formData.rating) || 5,
        description: formData.description,
        images: finalImages,
        isFeatured: Boolean(formData.isFeatured),
        isNew: Boolean(formData.isNew),
        specifications: {
          Material: formData.material,
          Ketebalan: formData.thickness,
          Warna: formData.color,
          Garansi: formData.warranty,
          Ukuran: formData.size,
        },
      });

      const dbCategories = await syncCategoriesFromDatabase(true);
      if (Array.isArray(dbCategories)) {
        setCategoriesList(dbCategories);
      }

      setShowEditModal(false);
      showToast(`Produk "${formData.name}" berhasil diperbarui di Database!`);
    } catch (err) {
      showToast(err?.message || "Gagal memperbarui produk di Database. Coba lagi.");
    }
  };

  /* =====================================================
     CONFIRM DELETE
  ===================================================== */
  const handleConfirmDelete = async () => {
    if (!selectedProduct) return;
    await deleteProduct(selectedProduct.id);
    const dbCategories = await syncCategoriesFromDatabase(true);
    if (Array.isArray(dbCategories)) {
      setCategoriesList(dbCategories);
    }

    setShowDeleteModal(false);
    showToast(`Produk "${selectedProduct.name}" berhasil dihapus dari Database.`);
  };

  /* =====================================================
     EXPORT TO CSV
  ===================================================== */
  const handleExportCSV = () => {
    if (products.length === 0) {
      showToast("Tidak ada produk untuk diekspor.");
      return;
    }

    const headers = ["ID", "Nama Produk", "Kategori", "Status", "Rating", "Material", "Ketebalan"];
    const rows = filteredProducts.map((p) => [
      p.id,
      `"${(p.name || "").replace(/"/g, '""')}"`,
      `"${p.category || ""}"`,
      p.status,
      p.rating || 5,
      `"${p.specifications?.Material || ""}"`,
      `"${p.specifications?.Ketebalan || ""}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `daftar_produk_abcarpet_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(`Berhasil mengekspor ${filteredProducts.length} produk ke file CSV!`);
  };

  /* =====================================================
     FILTER PRODUCT
  ===================================================== */
  const filteredProducts = products.filter((product) => {
    const searchLower = search.toLowerCase();
    const matchSearch =
      (product.name || "").toLowerCase().includes(searchLower) ||
      (product.id || "").toString().includes(searchLower) ||
      (product.category || "").toLowerCase().includes(searchLower);

    const matchCategory =
      category === "Semua Kategori" || product.category === category;

    const matchStatus =
      statusFilter === "Semua Status" ||
      (statusFilter === "Aktif" && product.status === "Aktif") ||
      (statusFilter === "Nonaktif" && product.status === "Nonaktif");

    return matchSearch && matchCategory && matchStatus;
  });

  // Calculate stats
  const totalProducts = products.length;
  const activeProducts = products.filter((p) => p.status === "Aktif").length;
  const featuredProducts = products.filter((p) => p.isFeatured).length;
  const uniqueCategories = new Set(products.map((p) => p.category)).size;

  return (
    <div className="admin-layout">
      {/* =================================================
          SIDEBAR
      ================================================= */}
      <Sidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      {/* =================================================
          MAIN
      ================================================= */}
      <main className={`admin-main ${collapsed ? "sidebar-collapsed" : ""}`}>
        {/* =================================================
            HEADER
        ================================================= */}
        <AdminHeader
          title="Kelola Produk"
          breadcrumb="ADMIN / KATALOG"
          setMobileOpen={setMobileOpen}
        />

        {/* =================================================
            CONTENT
        ================================================= */}
        <section className="admin-content">
          {/* =================================================
              PAGE HEADING & ACTION
          ================================================= */}
          <div className="page-heading">
            <div>
              <h2>Katalog Produk Karpet</h2>
              <p>Kelola seluruh katalog produk karpet Rumah Indah Carpet secara terpusat.</p>
            </div>

            <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                className="secondary-button"
                onClick={() => fetchProductsFromDB(true)}
                disabled={isSyncing}
                title="Sinkronkan data dengan database PostgreSQL melalui Prisma"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "9px 15px",
                  background: "rgba(59, 130, 246, 0.12)",
                  border: "1px solid rgba(59, 130, 246, 0.3)",
                  color: "#60a5fa",
                  borderRadius: "8px",
                  fontWeight: 600,
                  fontSize: "13px",
                  cursor: isSyncing ? "not-allowed" : "pointer",
                }}
              >
                <Package size={15} className={isSyncing ? "spin-icon" : ""} />
                <span>{isSyncing ? "Menyinkronkan..." : "Sinkron Prisma"}</span>
              </button>

              <button
                type="button"
                className="primary-button"
                onClick={handleOpenAdd}
              >
                <Plus size={17} />
                <span>Tambah Produk</span>
              </button>
            </div>
          </div>

          {/* =================================================
              STATISTICS
          ================================================= */}
          <div className="stats-grid">
            {/* TOTAL PRODUK */}
            <div className="stat-card">
              <div className="stat-icon blue">
                <Package size={21} />
              </div>
              <div>
                <span>Total Produk</span>
                <strong>{totalProducts}</strong>
              </div>
            </div>

            {/* PRODUK AKTIF */}
            <div className="stat-card">
              <div className="stat-icon green">
                <CheckCircle2 size={21} />
              </div>
              <div>
                <span>Produk Aktif</span>
                <strong>{activeProducts}</strong>
              </div>
            </div>

            {/* PRODUK UNGGULAN */}
            <div className="stat-card">
              <div className="stat-icon yellow">
                <Star size={21} />
              </div>
              <div>
                <span>Produk Unggulan</span>
                <strong>{featuredProducts}</strong>
              </div>
            </div>

            {/* KATEGORI */}
            <div className="stat-card">
              <div className="stat-icon purple">
                <TagsIcon />
              </div>
              <div>
                <span>Kategori</span>
                <strong>{uniqueCategories || 5}</strong>
              </div>
            </div>
          </div>

          {/* =================================================
              PRODUCT CARD
          ================================================= */}
          <div className="products-card">
            {/* CARD HEADER */}
            <div className="products-card-header">
              <div className="products-card-header-left">
                <h3>Daftar Produk Karpet</h3>
                <p>{filteredProducts.length} dari {totalProducts} produk terdaftar</p>
              </div>
            </div>

            {/* =================================================
                TOOLBAR & FILTERS
            ================================================= */}
            <div className="admin-product-filter-bar">
              {/* SEARCH */}
              <div className="admin-search-input-wrapper">
                <Search size={16} />
                <input
                  type="text"
                  className="admin-search-input"
                  placeholder="Cari nama produk atau ID..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              {/* FILTER SELECTS */}
              <div className="admin-product-select-group">
                {/* CATEGORY SELECT */}
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="admin-select-filter"
                >
                  <option value="Semua Kategori">Semua Kategori</option>
                  {categoriesList.map((cat) => (
                    <option key={cat.id || cat.name} value={cat.name}>
                      {cat.name}
                    </option>
                  ))}
                </select>

                {/* STATUS FILTER */}
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="admin-select-filter"
                >
                  <option value="Semua Status">Semua Status</option>
                  <option value="Aktif">✓ Status Aktif</option>
                  <option value="Nonaktif">Status Nonaktif</option>
                </select>
              </div>
            </div>

            {/* =================================================
                DESKTOP TABLE
            ================================================= */}
            <div className="table-wrapper products-desktop-table">
              <table className="products-table">
                <thead>
                  <tr>
                    <th>Produk</th>
                    <th>Kategori</th>
                    <th>Status</th>
                    <th style={{ textAlign: "center" }}>Aksi</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredProducts.length > 0 ? (
                    filteredProducts.map((product) => {
                      const isDropdownOpen = activeDropdownId === product.id;
                      const coverImg = product.images?.[0];

                      return (
                        <tr key={product.id}>
                          {/* PRODUK */}
                          <td>
                            <div className="product-info">
                              <div
                                className="product-image"
                                style={{ overflow: "hidden", position: "relative" }}
                              >
                                {coverImg ? (
                                  <img
                                    src={coverImg}
                                    alt={product.name}
                                    style={{
                                      width: "100%",
                                      height: "100%",
                                      objectFit: "cover",
                                      borderRadius: "8px",
                                    }}
                                  />
                                ) : (
                                  <Package size={19} />
                                )}
                              </div>

                              <div>
                                <strong>{product.name}</strong>
                                <div style={{ display: "flex", gap: "6px", alignItems: "center", marginTop: "2px", flexWrap: "wrap" }}>
                                  <span>ID #{product.id}</span>
                                  {product.isFeatured && (
                                    <span style={{ fontSize: "10px", background: "rgba(234, 179, 8, 0.18)", color: "#facc15", padding: "1px 6px", borderRadius: "4px", fontWeight: 700, border: "1px solid rgba(234, 179, 8, 0.3)" }}>
                                      ⭐ Unggulan
                                    </span>
                                  )}
                                  {product.isNew && (
                                    <span style={{ fontSize: "10px", background: "rgba(34, 197, 94, 0.18)", color: "#4ade80", padding: "1px 6px", borderRadius: "4px", fontWeight: 700, border: "1px solid rgba(34, 197, 94, 0.3)" }}>
                                      🔥 Terbaru
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* KATEGORI */}
                          <td>
                            <span className="category-badge">
                              {product.category}
                            </span>
                          </td>

                          {/* STATUS */}
                          <td>
                            <span
                              className={`status ${
                                product.status === "Aktif" ? "active" : "inactive"
                              }`}
                            >
                              {product.status || "Aktif"}
                            </span>
                          </td>

                          {/* AKSI */}
                          <td>
                            <div
                              className="admin-table-actions"
                              style={{ justifyContent: "center" }}
                            >
                              {/* VIEW WEBSITE BUTTON */}
                              <Link
                                href={`/product/${product.id}`}
                                target="_blank"
                                className="admin-table-action-btn view"
                                title={`Buka ${product.name} di Website`}
                                aria-label={`Buka ${product.name} di Website`}
                              >
                                <ExternalLink size={14} />
                              </Link>

                              {/* EDIT BUTTON */}
                              <button
                                type="button"
                                className="admin-table-action-btn edit"
                                onClick={() => handleOpenEdit(product)}
                                title={`Edit ${product.name}`}
                                aria-label={`Edit ${product.name}`}
                              >
                                <Pencil size={14} />
                              </button>

                              {/* TOGGLE STATUS BUTTON */}
                              <button
                                type="button"
                                className={`admin-table-action-btn toggle ${
                                  product.status === "Aktif" ? "active" : "inactive"
                                }`}
                                onClick={() => handleToggleStatus(product)}
                                title={
                                  product.status === "Aktif"
                                    ? "Nonaktifkan Produk"
                                    : "Aktifkan Produk"
                                }
                                aria-label={
                                  product.status === "Aktif"
                                    ? "Nonaktifkan Produk"
                                    : "Aktifkan Produk"
                                }
                              >
                                {product.status === "Aktif" ? (
                                  <ToggleLeft size={16} />
                                ) : (
                                  <ToggleRight size={16} />
                                )}
                              </button>

                              {/* DELETE BUTTON */}
                              <button
                                type="button"
                                className="admin-table-action-btn delete"
                                onClick={() => handleOpenDelete(product)}
                                title={`Hapus ${product.name}`}
                                aria-label={`Hapus ${product.name}`}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="4" style={{ textAlign: "center", padding: "40px" }}>
                        <Package size={36} color="#94a3b8" style={{ marginBottom: "10px" }} />
                        <h4 style={{ margin: "0 0 6px" }}>Tidak ada produk ditemukan</h4>
                        <p style={{ margin: 0, color: "#64748b", fontSize: "13px" }}>
                          Coba sesuaikan kata kunci pencarian atau filter kategori Anda.
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* =================================================
                MOBILE CARD LIST (RESPONSIVE)
            ================================================= */}
            <div className="products-mobile-list">
              {filteredProducts.length > 0 ? (
                filteredProducts.map((product) => {
                  const coverImg = product.images?.[0];

                  return (
                    <div key={product.id} className="product-mobile-card">
                      <div className="product-mobile-card-top">
                        <div className="product-mobile-thumb">
                          {coverImg ? (
                            <img
                              src={coverImg}
                              alt={product.name}
                            />
                          ) : (
                            <Package size={20} />
                          )}
                        </div>

                        <div className="product-mobile-info">
                          <strong className="product-mobile-name">{product.name}</strong>
                          <div className="product-mobile-tags">
                            <span className="product-mobile-id">ID #{product.id}</span>
                            {product.isFeatured && (
                              <span className="product-tag-featured">
                                ⭐ Unggulan
                              </span>
                            )}
                            {product.isNew && (
                              <span className="product-tag-new">
                                🔥 Terbaru
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="product-mobile-meta-row">
                        <span className="category-badge">
                          {product.category}
                        </span>
                        <span
                          className={`status ${
                            product.status === "Aktif" ? "active" : "inactive"
                          }`}
                        >
                          {product.status || "Aktif"}
                        </span>
                      </div>

                      <div className="product-mobile-actions-row">
                        <button
                          type="button"
                          className="admin-action-btn-pill edit"
                          onClick={() => handleOpenEdit(product)}
                          title={`Edit ${product.name}`}
                        >
                          <Pencil size={13} />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          className="admin-action-btn-pill toggle"
                          onClick={() => handleToggleStatus(product)}
                          title={product.status === "Aktif" ? "Nonaktifkan" : "Aktifkan"}
                        >
                          {product.status === "Aktif" ? (
                            <>
                              <ToggleLeft size={14} color="#ea580c" />
                              <span>Nonaktif</span>
                            </>
                          ) : (
                            <>
                              <ToggleRight size={14} color="#16a34a" />
                              <span>Aktifkan</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          className="admin-action-btn-pill delete"
                          onClick={() => handleOpenDelete(product)}
                          title={`Hapus ${product.name}`}
                        >
                          <Trash2 size={13} />
                          <span>Hapus</span>
                        </button>

                        <Link
                          href={`/product/${product.id}`}
                          target="_blank"
                          className="admin-action-btn-pill web"
                          title="Buka Halaman Produk di Website"
                        >
                          <ExternalLink size={13} />
                          <span>Web</span>
                        </Link>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="admin-empty-state-card">
                  <Package size={36} color="#94a3b8" style={{ marginBottom: "10px" }} />
                  <h4>Tidak ada produk ditemukan</h4>
                  <p>Coba sesuaikan kata kunci pencarian atau filter kategori Anda.</p>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* =================================================
          MODAL TAMBAH PRODUK
      ================================================= */}
      {showAddModal && (
        <div className="admin-modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div
            className="admin-modal-box"
            style={{ maxWidth: "620px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-modal-header">
              <h3>Tambah Produk Baru</h3>
              <button
                type="button"
                className="admin-modal-close"
                onClick={() => setShowAddModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveNew}>
              <div className="admin-modal-body" style={{ maxHeight: "75vh", overflowY: "auto" }}>
                {/* NAMA PRODUK */}
                <div className="admin-form-group">
                  <label>
                    Nama Produk Karpet <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    className="admin-input"
                    placeholder="Contoh: Karpet Masjid Premium Turkish"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>

                {/* KATEGORI */}
                <div className="admin-form-group">
                  <label>Kategori Karpet</label>
                  <input
                    type="text"
                    list="product-categories-add"
                    className="admin-input"
                    placeholder="Pilih atau ketik kategori karpet baru..."
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  />
                  <datalist id="product-categories-add">
                    {categoriesList.map((cat) => (
                      <option key={cat.id || cat.name} value={cat.name} />
                    ))}
                  </datalist>
                </div>

                {/* STATUS */}
                <div className="admin-form-group">
                  <label>Status Publikasi</label>
                  <select
                    className="admin-select"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  >
                    <option value="Aktif">Aktif (Tampilkan di Katalog)</option>
                    <option value="Nonaktif">Nonaktif (Draft)</option>
                  </select>
                </div>

                {/* TAMPILAN BERANDA (KOLEKSI UNGGULAN & PRODUK TERBARU) */}
                <div className="admin-form-group" style={{ background: "rgba(59, 130, 246, 0.08)", padding: "14px 16px", borderRadius: "10px", border: "1px solid rgba(59, 130, 246, 0.22)", marginBottom: "16px" }}>
                  <label style={{ fontSize: "12px", fontWeight: 700, color: "#60a5fa", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "10px", display: "block" }}>
                    Penempatan di Halaman Beranda User
                  </label>
                  <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "13px", color: "#f1f5f9", fontWeight: 500 }}>
                      <input
                        type="checkbox"
                        checked={formData.isFeatured}
                        onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                        style={{ width: "16px", height: "16px", accentColor: "#eab308", cursor: "pointer" }}
                      />
                      <span>⭐ <strong>Koleksi Unggulan</strong> (Tampil di section Beranda)</span>
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "13px", color: "#f1f5f9", fontWeight: 500 }}>
                      <input
                        type="checkbox"
                        checked={formData.isNew}
                        onChange={(e) => setFormData({ ...formData, isNew: e.target.checked })}
                        style={{ width: "16px", height: "16px", accentColor: "#22c55e", cursor: "pointer" }}
                      />
                      <span>🔥 <strong>Produk Terbaru</strong> (Tampil di section Beranda)</span>
                    </label>
                  </div>
                </div>

                {/* GALERI FOTO PRODUK (MULTI-FOTO & URL) */}
                <div className="portfolio-admin-gallery-box" style={{ marginBottom: "18px" }}>
                  <div className="portfolio-admin-gallery-header">
                    <div className="portfolio-admin-gallery-title">
                      <Layers size={16} />
                      <span>Galeri Foto Produk ({formData.images?.length || 0} Foto)</span>
                    </div>

                    <label
                      className="admin-btn-secondary"
                      style={{
                        padding: "6px 12px",
                        fontSize: "12px",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <Upload size={13} />
                      <span>+ Unggah Multi-Foto</span>
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={handleImageFileUpload}
                      />
                    </label>
                  </div>

                  {/* INPUT URL FOTO TAMBAHAN */}
                  <div style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
                    <input
                      type="text"
                      className="admin-input"
                      style={{ fontSize: "12.5px", padding: "7px 10px" }}
                      placeholder="Atau tempel URL gambar (https://...)"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddImageUrl();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="admin-btn-primary"
                      style={{ padding: "0 14px", fontSize: "12px", whiteSpace: "nowrap" }}
                      onClick={handleAddImageUrl}
                    >
                      + Tambah
                    </button>
                  </div>

                  {/* THUMBNAIL PREVIEW GRID */}
                  {formData.images && formData.images.length > 0 ? (
                    <div className="portfolio-admin-thumbs-grid">
                      {formData.images.map((imgUrl, idx) => {
                        const isCover = idx === 0;

                        return (
                          <div
                            key={idx}
                            className={`portfolio-admin-thumb-card ${isCover ? "is-cover" : ""}`}
                          >
                            <img src={imgUrl} alt={`Foto ${idx + 1}`} />

                            {isCover && (
                              <span className="cover-badge">
                                <Star size={10} /> Cover
                              </span>
                            )}

                            <span className="index-badge">#{idx + 1}</span>

                            <div className="thumb-actions">
                              {!isCover && (
                                <button
                                  type="button"
                                  className="thumb-action-btn star"
                                  title="Jadikan Foto Utama (Cover)"
                                  onClick={() => handleSetCoverImage(imgUrl)}
                                >
                                  <Star size={11} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="thumb-action-btn"
                                title="Hapus foto dari galeri"
                                onClick={() => handleRemoveImage(idx)}
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      style={{
                        textAlign: "center",
                        padding: "20px 10px",
                        background: "rgba(255, 255, 255, 0.03)",
                        borderRadius: "8px",
                        border: "1px dashed rgba(226, 232, 240, 0.2)",
                      }}
                    >
                      <ImageIcon size={28} color="#94a3b8" style={{ marginBottom: "6px" }} />
                      <p style={{ margin: 0, fontSize: "12px", color: "#94a3b8" }}>
                        Belum ada foto produk. Unggah beberapa foto atau tempel URL di atas.
                      </p>
                    </div>
                  )}
                </div>

                {/* DESKRIPSI */}
                <div className="admin-form-group">
                  <label>Deskripsi Produk</label>
                  <textarea
                    className="admin-textarea"
                    rows={3}
                    placeholder="Tuliskan keunggulan bahan, kelembutan, dan ketahanan karpet..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>

                {/* SPESIFIKASI TEKNIS */}
                <div className="admin-specs-box">
                  <h4 className="admin-specs-heading">
                    📋 Spesifikasi Teknis Produk
                  </h4>

                  <div className="admin-form-row">
                    <div className="admin-form-group">
                      <label style={{ fontSize: "11px" }}>Material Bahan</label>
                      <input
                        type="text"
                        className="admin-input"
                        placeholder="Contoh: Polypropylene Premium"
                        value={formData.material}
                        onChange={(e) => setFormData({ ...formData, material: e.target.value })}
                      />
                    </div>
                    <div className="admin-form-group">
                      <label style={{ fontSize: "11px" }}>Ketebalan</label>
                      <input
                        type="text"
                        className="admin-input"
                        placeholder="Contoh: 12 mm"
                        value={formData.thickness}
                        onChange={(e) => setFormData({ ...formData, thickness: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="admin-form-row">
                    <div className="admin-form-group">
                      <label style={{ fontSize: "11px" }}>Pilihan Warna</label>
                      <input
                        type="text"
                        className="admin-input"
                        placeholder="Contoh: Maroon / Hijau"
                        value={formData.color}
                        onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                      />
                    </div>
                    <div className="admin-form-group">
                      <label style={{ fontSize: "11px" }}>Garansi</label>
                      <input
                        type="text"
                        className="admin-input"
                        placeholder="Contoh: 1 Tahun"
                        value={formData.warranty}
                        onChange={(e) => setFormData({ ...formData, warranty: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="admin-form-group">
                    <label style={{ fontSize: "11px" }}>Ukuran</label>
                    <input
                      type="text"
                      className="admin-input"
                      placeholder="Contoh: Custom Sesuai Ruangan / Tile 50x50"
                      value={formData.size}
                      onChange={(e) => setFormData({ ...formData, size: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="admin-modal-footer">
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => setShowAddModal(false)}
                >
                  Batal
                </button>
                <button type="submit" className="admin-btn-primary">
                  Simpan Produk Baru
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================
          MODAL EDIT PRODUK
      ================================================= */}
      {showEditModal && (
        <div className="admin-modal-backdrop" onClick={() => setShowEditModal(false)}>
          <div
            className="admin-modal-box"
            style={{ maxWidth: "620px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-modal-header">
              <h3>Edit Data Produk</h3>
              <button
                type="button"
                className="admin-modal-close"
                onClick={() => setShowEditModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit}>
              <div className="admin-modal-body" style={{ maxHeight: "75vh", overflowY: "auto" }}>
                {/* NAMA PRODUK */}
                <div className="admin-form-group">
                  <label>
                    Nama Produk Karpet <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    className="admin-input"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>

                {/* KATEGORI */}
                <div className="admin-form-group">
                  <label>Kategori Karpet</label>
                  <input
                    type="text"
                    list="product-categories-edit"
                    className="admin-input"
                    placeholder="Pilih atau ketik kategori karpet baru..."
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  />
                  <datalist id="product-categories-edit">
                    {categoriesList.map((cat) => (
                      <option key={cat.id || cat.name} value={cat.name} />
                    ))}
                  </datalist>
                </div>

                {/* STATUS */}
                <div className="admin-form-group">
                  <label>Status Publikasi</label>
                  <select
                    className="admin-select"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  >
                    <option value="Aktif">Aktif (Tampilkan di Katalog)</option>
                    <option value="Nonaktif">Nonaktif (Draft)</option>
                  </select>
                </div>

                {/* TAMPILAN BERANDA (KOLEKSI UNGGULAN & PRODUK TERBARU) */}
                <div className="admin-form-group" style={{ background: "rgba(59, 130, 246, 0.08)", padding: "14px 16px", borderRadius: "10px", border: "1px solid rgba(59, 130, 246, 0.22)", marginBottom: "16px" }}>
                  <label style={{ fontSize: "12px", fontWeight: 700, color: "#60a5fa", textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "10px", display: "block" }}>
                    Penempatan di Halaman Beranda User
                  </label>
                  <div style={{ display: "flex", gap: "20px", flexWrap: "wrap" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "13px", color: "#f1f5f9", fontWeight: 500 }}>
                      <input
                        type="checkbox"
                        checked={formData.isFeatured}
                        onChange={(e) => setFormData({ ...formData, isFeatured: e.target.checked })}
                        style={{ width: "16px", height: "16px", accentColor: "#eab308", cursor: "pointer" }}
                      />
                      <span>⭐ <strong>Koleksi Unggulan</strong> (Tampil di section Beranda)</span>
                    </label>

                    <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "13px", color: "#f1f5f9", fontWeight: 500 }}>
                      <input
                        type="checkbox"
                        checked={formData.isNew}
                        onChange={(e) => setFormData({ ...formData, isNew: e.target.checked })}
                        style={{ width: "16px", height: "16px", accentColor: "#22c55e", cursor: "pointer" }}
                      />
                      <span>🔥 <strong>Produk Terbaru</strong> (Tampil di section Beranda)</span>
                    </label>
                  </div>
                </div>

                {/* GALERI FOTO PRODUK (MULTI-FOTO & URL) */}
                <div className="portfolio-admin-gallery-box" style={{ marginBottom: "18px" }}>
                  <div className="portfolio-admin-gallery-header">
                    <div className="portfolio-admin-gallery-title">
                      <Layers size={16} />
                      <span>Galeri Foto Produk ({formData.images?.length || 0} Foto)</span>
                    </div>

                    <label
                      className="admin-btn-secondary"
                      style={{
                        padding: "6px 12px",
                        fontSize: "12px",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <Upload size={13} />
                      <span>+ Unggah Multi-Foto</span>
                      <input
                        type="file"
                        multiple
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={handleImageFileUpload}
                      />
                    </label>
                  </div>

                  {/* INPUT URL FOTO TAMBAHAN */}
                  <div style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
                    <input
                      type="text"
                      className="admin-input"
                      style={{ fontSize: "12.5px", padding: "7px 10px" }}
                      placeholder="Atau tempel URL gambar (https://...)"
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddImageUrl();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="admin-btn-primary"
                      style={{ padding: "0 14px", fontSize: "12px", whiteSpace: "nowrap" }}
                      onClick={handleAddImageUrl}
                    >
                      + Tambah
                    </button>
                  </div>

                  {/* THUMBNAIL PREVIEW GRID */}
                  {formData.images && formData.images.length > 0 ? (
                    <div className="portfolio-admin-thumbs-grid">
                      {formData.images.map((imgUrl, idx) => {
                        const isCover = idx === 0;

                        return (
                          <div
                            key={idx}
                            className={`portfolio-admin-thumb-card ${isCover ? "is-cover" : ""}`}
                          >
                            <img src={imgUrl} alt={`Foto ${idx + 1}`} />

                            {isCover && (
                              <span className="cover-badge">
                                <Star size={10} /> Cover
                              </span>
                            )}

                            <span className="index-badge">#{idx + 1}</span>

                            <div className="thumb-actions">
                              {!isCover && (
                                <button
                                  type="button"
                                  className="thumb-action-btn star"
                                  title="Jadikan Foto Utama (Cover)"
                                  onClick={() => handleSetCoverImage(imgUrl)}
                                >
                                  <Star size={11} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="thumb-action-btn"
                                title="Hapus foto dari galeri"
                                onClick={() => handleRemoveImage(idx)}
                              >
                                <Trash2 size={11} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      style={{
                        textAlign: "center",
                        padding: "20px 10px",
                        background: "rgba(255, 255, 255, 0.03)",
                        borderRadius: "8px",
                        border: "1px dashed rgba(226, 232, 240, 0.2)",
                      }}
                    >
                      <ImageIcon size={28} color="#94a3b8" style={{ marginBottom: "6px" }} />
                      <p style={{ margin: 0, fontSize: "12px", color: "#94a3b8" }}>
                        Belum ada foto produk. Unggah beberapa foto atau tempel URL di atas.
                      </p>
                    </div>
                  )}
                </div>

                {/* DESKRIPSI */}
                <div className="admin-form-group">
                  <label>Deskripsi Produk</label>
                  <textarea
                    className="admin-textarea"
                    rows={3}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  />
                </div>

                {/* SPESIFIKASI TEKNIS */}
                <div className="admin-specs-box">
                  <h4 className="admin-specs-heading">
                    📋 Spesifikasi Teknis Produk
                  </h4>

                  <div className="admin-form-row">
                    <div className="admin-form-group">
                      <label style={{ fontSize: "11px" }}>Material Bahan</label>
                      <input
                        type="text"
                        className="admin-input"
                        value={formData.material}
                        onChange={(e) => setFormData({ ...formData, material: e.target.value })}
                      />
                    </div>
                    <div className="admin-form-group">
                      <label style={{ fontSize: "11px" }}>Ketebalan</label>
                      <input
                        type="text"
                        className="admin-input"
                        value={formData.thickness}
                        onChange={(e) => setFormData({ ...formData, thickness: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="admin-form-row">
                    <div className="admin-form-group">
                      <label style={{ fontSize: "11px" }}>Pilihan Warna</label>
                      <input
                        type="text"
                        className="admin-input"
                        value={formData.color}
                        onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                      />
                    </div>
                    <div className="admin-form-group">
                      <label style={{ fontSize: "11px" }}>Garansi</label>
                      <input
                        type="text"
                        className="admin-input"
                        value={formData.warranty}
                        onChange={(e) => setFormData({ ...formData, warranty: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="admin-form-group">
                    <label style={{ fontSize: "11px" }}>Ukuran</label>
                    <input
                      type="text"
                      className="admin-input"
                      value={formData.size}
                      onChange={(e) => setFormData({ ...formData, size: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="admin-modal-footer">
                <button
                  type="button"
                  className="admin-btn-secondary"
                  onClick={() => setShowEditModal(false)}
                >
                  Batal
                </button>
                <button type="submit" className="admin-btn-primary">
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================
          MODAL HAPUS PRODUK
      ================================================= */}
      {showDeleteModal && (
        <div className="admin-modal-backdrop" onClick={() => setShowDeleteModal(false)}>
          <div
            className="admin-modal-box"
            style={{ maxWidth: "460px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-modal-header">
              <h3>Hapus Produk</h3>
              <button
                type="button"
                className="admin-modal-close"
                onClick={() => setShowDeleteModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="admin-modal-body">
              <p style={{ margin: 0, color: "#475569", fontSize: "14px", lineHeight: 1.6 }}>
                Apakah Anda yakin ingin menghapus produk <strong>"{selectedProduct?.name}"</strong> (ID #{selectedProduct?.id})? Tindakan ini tidak dapat dibatalkan.
              </p>
            </div>

            <div className="admin-modal-footer">
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => setShowDeleteModal(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className="admin-btn-danger"
                onClick={handleConfirmDelete}
              >
                Ya, Hapus Produk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================
          TOAST NOTIFICATION
      ================================================= */}
      {toastMessage && (
        <div className="admin-toast-success">
          <CheckCircle size={18} />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   CATEGORY ICON
========================================================= */
function TagsIcon() {
  return (
    <span
      style={{
        fontSize: "17px",
        fontWeight: 700,
      }}
    >
      #
    </span>
  );
}