import React, { useState } from 'react';
import axios from 'axios';
import {
  Image,
  RefreshCw,
  FileText,
  Download,
  Upload,
  FolderOpen,
  CheckCircle,
  AlertCircle,
  Video,
  Layers,
  Crosshair,
  Eye,
  EyeOff,
  Type
} from 'lucide-react';

const API_BASE = 'http://localhost:3001/api';

function App() {
  const [activeTab, setActiveTab] = useState('logo');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Logo Converter State
  const [logoFile, setLogoFile] = useState(null);
  const [downloadUrl, setDownloadUrl] = useState(null);

  // WebP Batch State
  const [webpFolderPath, setWebpFolderPath] = useState('');
  const [webpCount, setWebpCount] = useState(0);

  // CSV Renamer State
  const [csvFile, setCsvFile] = useState(null);
  const [renameFolderPath, setRenameFolderPath] = useState('');
  const [fileNameCol, setFileNameCol] = useState('SKU');
  const [outputFormat, setOutputFormat] = useState('{SKU}-{Name}');
  const [renameCount, setRenameCount] = useState(0);

  // Video Converter State
  const [videoFile, setVideoFile] = useState(null);
  const [videoDownloadUrl, setVideoDownloadUrl] = useState(null);

  // Logo Placer State
  const [placerProduct, setPlacerProduct] = useState(null);
  const [placerLogo, setPlacerLogo] = useState(null);
  const [showLogo, setShowLogo] = useState(true);
  const [logoTransform, setLogoTransform] = useState({ x: 10, y: 10, scale: 20 });
  const [placerDownloadUrl, setPlacerDownloadUrl] = useState(null);
  const [isSuggesting, setIsSuggesting] = useState(false);

  // Watermark State
  const [showWatermark, setShowWatermark] = useState(false);
  const [watermarkText, setWatermarkText] = useState('DANGO');
  const [watermarkTransform, setWatermarkTransform] = useState({
    x: 50, y: 50, size: 24, opacity: 0.2, font: 'Inter, sans-serif', rotation: -45, color: '#ffffff', autoSize: true
  });

  // Watermark Auto-sizing Logic
  React.useEffect(() => {
    if (watermarkTransform.autoSize && watermarkText) {
      // rough heuristic: font size % relative to length and rotation
      const rad = Math.abs(watermarkTransform.rotation * (Math.PI / 180));
      const len = watermarkText.length || 1;
      // Heuristic: fix width/height constraints
      // fontSize = 100 / (len * 0.6 * cos(rad) + sin(rad))
      const scaleFactor = 100 / (len * 0.6 * Math.cos(rad) + Math.sin(rad));
      setWatermarkTransform(prev => ({ ...prev, size: Math.min(Math.floor(scaleFactor * 0.8), 100) }));
    }
  }, [watermarkText, watermarkTransform.rotation, watermarkTransform.autoSize]);

  const resetMessages = () => {
    setError(null);
    setSuccess(null);
  };

  const handleLogoConvert = async (e) => {
    e.preventDefault();
    if (!logoFile) return;

    resetMessages();
    setLoading(true);
    const formData = new FormData();
    formData.append('logo', logoFile);

    try {
      const res = await axios.post(`${API_BASE}/convert-logo`, formData);
      setDownloadUrl(res.data.downloadUrl);
      setSuccess('Logo converted successfully!');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to convert logo');
    } finally {
      setLoading(false);
    }
  };

  const handleWebPConvert = async (e) => {
    e.preventDefault();
    if (!webpFolderPath) return;

    resetMessages();
    setLoading(true);
    try {
      const res = await axios.post(`${API_BASE}/convert-webp`, { folderPath: webpFolderPath });
      setWebpCount(res.data.count);
      setSuccess(`Successfully converted ${res.data.count} images to WebP!`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to convert images');
    } finally {
      setLoading(false);
    }
  };

  const handleRename = async (e) => {
    e.preventDefault();
    if (!csvFile || !renameFolderPath) return;

    resetMessages();
    setLoading(true);
    const formData = new FormData();
    formData.append('csv', csvFile);
    formData.append('folderPath', renameFolderPath);
    formData.append('mappingConfig', JSON.stringify({ fileNameCol, outputFormat }));

    try {
      const res = await axios.post(`${API_BASE}/rename-files`, formData);
      setRenameCount(res.data.count);
      setSuccess(`Successfully renamed ${res.data.count} files!`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to rename files');
    } finally {
      setLoading(false);
    }
  };

  const handleVideoConvert = async (e) => {
    e.preventDefault();
    if (!videoFile) return;

    resetMessages();
    setLoading(true);
    setVideoDownloadUrl(null);
    const formData = new FormData();
    formData.append('video', videoFile);

    try {
      const res = await axios.post(`${API_BASE}/convert-video`, formData);
      setVideoDownloadUrl(res.data.downloadUrl);
      setSuccess('Video conversion started! This may take a moment...');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to convert video');
    } finally {
      setLoading(false);
    }
  };

  const findGoodSpot = () => {
    if (!placerProduct) return;
    setIsSuggesting(true);

    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = URL.createObjectURL(placerProduct);

    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const size = 50; // Optimized from 100
      canvas.width = size;
      canvas.height = size;
      ctx.drawImage(img, 0, 0, size, size);

      const imageData = ctx.getImageData(0, 0, size, size).data;
      const gridCount = 10;
      const cellSize = size / gridCount;

      let bestX = 0, bestY = 0, minVariance = Infinity;

      for (let gy = 0; gy < gridCount - 2; gy++) {
        for (let gx = 0; gx < gridCount - 2; gx++) {
          let sum = 0, sumSq = 0, count = 0;
          for (let py = gy * cellSize; py < (gy + 2) * cellSize; py++) {
            for (let px = gx * cellSize; px < (gx + 2) * cellSize; px++) {
              const idx = (Math.floor(py) * size + Math.floor(px)) * 4;
              const brightness = (imageData[idx] + imageData[idx + 1] + imageData[idx + 2]) / 3;
              sum += brightness;
              sumSq += brightness * brightness;
              count++;
            }
          }
          const avg = sum / count;
          const variance = (sumSq / count) - (avg * avg);

          // Corner bias
          const distToEdge = Math.min(gx, gy, gridCount - gx, gridCount - gy);
          const bias = distToEdge * 2;

          if (variance + bias < minVariance) {
            minVariance = variance + bias;
            bestX = gx * (100 / gridCount);
            bestY = gy * (100 / gridCount);
          }
        }
      }

      setLogoTransform(prev => ({ ...prev, x: bestX, y: bestY }));
      setIsSuggesting(false);
      setSuccess('Found a clean spot for your logo!');
    };
  };

  const handlePlaceLogo = async (e) => {
    e.preventDefault();
    if (!placerProduct || !placerLogo) return;

    resetMessages();
    setLoading(true);
    const formData = new FormData();
    formData.append('product', placerProduct);
    formData.append('logo', placerLogo);
    formData.append('x', logoTransform.x);
    formData.append('y', logoTransform.y);
    formData.append('scale', logoTransform.scale);
    formData.append('showLogo', showLogo);

    // Watermark params
    formData.append('showWatermark', showWatermark);
    formData.append('watermarkText', watermarkText);
    formData.append('watermarkTransform', JSON.stringify(watermarkTransform));

    try {
      const res = await axios.post(`${API_BASE}/place-logo`, formData);
      setPlacerDownloadUrl(res.data.downloadUrl);
      setSuccess('Image composed successfully!');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to compose image');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (e, customUrl) => {
    e.preventDefault();
    const urlToDownload = customUrl || downloadUrl;
    if (!urlToDownload) return;

    try {
      const fullUrl = `${API_BASE.replace('/api', '')}${urlToDownload}`;
      const response = await axios.get(fullUrl, {
        responseType: 'blob',
      });

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;

      const filename = urlToDownload.split('/').pop() || 'assets.zip';
      link.setAttribute('download', filename);

      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError('Failed to download the file. Please try again.');
    }
  };

  return (
    <div className="app-container">
      <header>
        <h1>Website Support Tools</h1>
        <p>Your premium suite for image processing and asset management</p>
      </header>

      <div className="tabs">
        <button
          className={`tab-btn ${activeTab === 'logo' ? 'active' : ''}`}
          onClick={() => { setActiveTab('logo'); resetMessages(); }}
        >
          <Image size={20} /> Logo Assets
        </button>
        <button
          className={`tab-btn ${activeTab === 'webp' ? 'active' : ''}`}
          onClick={() => { setActiveTab('webp'); resetMessages(); }}
        >
          <RefreshCw size={20} /> WebP Convert
        </button>
        <button
          className={`tab-btn ${activeTab === 'rename' ? 'active' : ''}`}
          onClick={() => { setActiveTab('rename'); resetMessages(); }}
        >
          <FileText size={20} /> CSV Renamer
        </button>
        <button
          className={`tab-btn ${activeTab === 'video' ? 'active' : ''}`}
          onClick={() => { setActiveTab('video'); resetMessages(); }}
        >
          <Video size={20} /> Video Convert
        </button>
        <button
          className={`tab-btn ${activeTab === 'placer' ? 'active' : ''}`}
          onClick={() => { setActiveTab('placer'); resetMessages(); }}
        >
          <Layers size={20} /> Logo Placer
        </button>
      </div>

      <main className="content-area">
        {error && <div className="error-message"><AlertCircle size={18} inline /> {error}</div>}
        {success && <div className="success-message"><CheckCircle size={18} inline /> {success}</div>}

        {activeTab === 'logo' && (
          <div className="card">
            <h2>Generate Logo Versions</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
              Upload your high-res logo to generate all web/app icons.
            </p>
            <form onSubmit={handleLogoConvert}>
              <div className="form-group">
                <label>Select Master Image (PNG/JPG)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setLogoFile(e.target.files[0])}
                />
              </div>
              <button className="btn-primary" disabled={loading || !logoFile}>
                {loading ? <div className="loader" /> : <><Upload size={20} /> Convert Logos</>}
              </button>
            </form>
            {downloadUrl && (
              <div className="results">
                <button
                  onClick={(e) => handleDownload(e)}
                  className="btn-primary"
                  style={{ background: '#10b981', border: 'none', width: '100%', cursor: 'pointer' }}
                >
                  <Download size={20} /> Download All Icons (.zip)
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'webp' && (
          <div className="card">
            <h2>Batch WebP Converter</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
              Convert all images in a local folder to WebP format instantly.
            </p>
            <form onSubmit={handleWebPConvert}>
              <div className="form-group">
                <label>Local Folder Absolute Path</label>
                <input
                  type="text"
                  placeholder="C:\Users\Name\Pictures\Project"
                  value={webpFolderPath}
                  onChange={(e) => setWebpFolderPath(e.target.value)}
                />
              </div>
              <button className="btn-primary" disabled={loading || !webpFolderPath}>
                {loading ? <div className="loader" /> : <><FolderOpen size={20} /> Start Conversion</>}
              </button>
            </form>
          </div>
        )}

        {activeTab === 'rename' && (
          <div className="card">
            <h2>CSV File Renamer</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
              Rename files in a folder based on a CSV mapping data.
            </p>
            <form onSubmit={handleRename}>
              <div className="form-group">
                <label>Select CSV File</label>
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setCsvFile(e.target.files[0])}
                />
              </div>
              <div className="form-group">
                <label>Local Folder Absolute Path</label>
                <input
                  type="text"
                  placeholder="C:\Assets\Products"
                  value={renameFolderPath}
                  onChange={(e) => setRenameFolderPath(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Key Column (Matches partial filename)</label>
                <input
                  type="text"
                  value={fileNameCol}
                  onChange={(e) => setFileNameCol(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>Output Filename Format</label>
                <input
                  type="text"
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value)}
                />
                <small style={{ color: 'var(--text-secondary)' }}>Use &#123;ColumnName&#125; as placeholders</small>
              </div>
              <button className="btn-primary" disabled={loading || !csvFile || !renameFolderPath}>
                {loading ? <div className="loader" /> : <><RefreshCw size={20} /> Rename Files</>}
              </button>
            </form>
          </div>
        )}

        {activeTab === 'video' && (
          <div className="card">
            <h2>Video to Web Formats</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
              Convert any video to optimized <strong>MP4</strong> and <strong>WebM</strong> for high-performance web display.
            </p>
            <form onSubmit={handleVideoConvert}>
              <div className="form-group">
                <label>Select Video File</label>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => setVideoFile(e.target.files[0])}
                />
              </div>
              <button className="btn-primary" disabled={loading || !videoFile}>
                {loading ? <div className="loader" /> : <><Upload size={20} /> Start Video Conversion</>}
              </button>
            </form>
            {videoDownloadUrl && (
              <div className="results">
                <button
                  onClick={(e) => handleDownload(e, videoDownloadUrl)}
                  className="btn-primary"
                  style={{ background: '#10b981', border: 'none', width: '100%', cursor: 'pointer' }}
                >
                  <Download size={20} /> Download Web Videos (.zip)
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'placer' && (
          <div className="card">
            <h2>Product Logo Placer</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
              Upload a product image and logo, then use <strong>Auto-Spot</strong> to find a clean area or adjust manually.
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 300px', gap: '2rem' }}>
              <div className="preview-canvas" style={{
                position: 'relative',
                background: '#0a0a0a',
                borderRadius: '1rem',
                overflow: 'hidden',
                aspectRatio: '4/3',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid rgba(255, 255, 255, 0.1)'
              }}>
                {placerProduct ? (
                  <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <img
                      src={URL.createObjectURL(placerProduct)}
                      style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                      alt="Product"
                    />
                    {placerLogo && showLogo && (
                      <div style={{
                        position: 'absolute',
                        left: `${logoTransform.x}%`,
                        top: `${logoTransform.y}%`,
                        width: `${logoTransform.scale}%`,
                        pointerEvents: 'none',
                        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                        filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.5))'
                      }}>
                        <img
                          src={URL.createObjectURL(placerLogo)}
                          style={{ width: '100%', display: 'block' }}
                          alt="Logo Preview"
                        />
                      </div>
                    )}
                    {showWatermark && watermarkText && (
                      <div style={{
                        position: 'absolute',
                        left: `${watermarkTransform.x}%`,
                        top: `${watermarkTransform.y}%`,
                        transform: `translate(-50%, -50%) rotate(${watermarkTransform.rotation}deg)`,
                        fontSize: `${(watermarkTransform.size / 100) * 400}px`,
                        color: watermarkTransform.color,
                        opacity: watermarkTransform.opacity,
                        fontFamily: watermarkTransform.font,
                        fontWeight: 'bold',
                        pointerEvents: 'none',
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                        textShadow: '0 2px 4px rgba(0,0,0,0.5)',
                        zIndex: 5
                      }}>
                        {watermarkText}
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ color: 'var(--text-secondary)', textAlign: 'center' }}>
                    <Image size={48} style={{ opacity: 0.3, marginBottom: '1rem' }} />
                    <p>Upload a product image to start</p>
                  </div>
                )}
                {isSuggesting && (
                  <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10 }}>
                    <div className="loader" />
                  </div>
                )}
              </div>

              <div className="controls" style={{ height: 'fit-content', maxHeight: '70vh', overflowY: 'auto', paddingRight: '0.5rem' }}>
                <div className="form-group">
                  <label>Product Image</label>
                  <input type="file" accept="image/*" onChange={(e) => setPlacerProduct(e.target.files[0])} />
                </div>

                {placerProduct && (
                  <>
                    <button
                      className="btn-primary"
                      onClick={findGoodSpot}
                      disabled={isSuggesting}
                      style={{ background: '#8b5cf6', marginBottom: '1.5rem', border: 'none' }}
                    >
                      <Crosshair size={18} /> Find Good Spot
                    </button>

                    <div style={{ marginBottom: '2rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                        <h3 style={{ margin: 0, fontSize: '0.9rem' }}>Logo Configuration</h3>
                        <button
                          className={`tab-btn ${showLogo ? 'active' : ''}`}
                          onClick={() => setShowLogo(!showLogo)}
                          style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}
                        >
                          {showLogo ? <Eye size={14} /> : <EyeOff size={14} />} {showLogo ? 'Visible' : 'Hidden'}
                        </button>
                      </div>

                      <div className="form-group">
                        <label>Logo File</label>
                        <input type="file" accept="image/*" onChange={(e) => setPlacerLogo(e.target.files[0])} />
                      </div>

                      {showLogo && placerLogo && (
                        <>
                          <div className="form-group">
                            <label>X Position ({logoTransform.x}%)</label>
                            <input
                              type="range" min="0" max="90"
                              value={logoTransform.x}
                              onChange={(e) => setLogoTransform(prev => ({ ...prev, x: parseInt(e.target.value) }))}
                            />
                          </div>
                          <div className="form-group">
                            <label>Y Position ({logoTransform.y}%)</label>
                            <input
                              type="range" min="0" max="90"
                              value={logoTransform.y}
                              onChange={(e) => setLogoTransform(prev => ({ ...prev, y: parseInt(e.target.value) }))}
                            />
                          </div>
                          <div className="form-group">
                            <label>Scale ({logoTransform.scale}%)</label>
                            <input
                              type="range" min="5" max="50"
                              value={logoTransform.scale}
                              onChange={(e) => setLogoTransform(prev => ({ ...prev, scale: parseInt(e.target.value) }))}
                            />
                          </div>
                        </>
                      )}
                    </div>

                    <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '1.5rem', marginBottom: '2rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
                        <h3 style={{ margin: 0, fontSize: '0.9rem' }}>Watermark Placer</h3>
                        <button
                          className={`tab-btn ${showWatermark ? 'active' : ''}`}
                          onClick={() => setShowWatermark(!showWatermark)}
                          style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}
                        >
                          {showWatermark ? <Eye size={14} /> : <EyeOff size={14} />} {showWatermark ? 'Visible' : 'Hidden'}
                        </button>
                      </div>

                      {showWatermark && (
                        <>
                          <div className="form-group">
                            <label>Watermark Text</label>
                            <input
                              type="text"
                              value={watermarkText}
                              onChange={(e) => setWatermarkText(e.target.value)}
                              placeholder="Enter text..."
                            />
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                            <div className="form-group">
                              <label>Color</label>
                              <input
                                type="color"
                                value={watermarkTransform.color}
                                onChange={(e) => setWatermarkTransform(prev => ({ ...prev, color: e.target.value }))}
                                style={{ height: '40px', padding: '2px', cursor: 'pointer' }}
                              />
                            </div>
                            <div className="form-group">
                              <label>Font Style</label>
                              <select
                                value={watermarkTransform.font}
                                onChange={(e) => setWatermarkTransform(prev => ({ ...prev, font: e.target.value }))}
                                style={{ height: '40px' }}
                              >
                                <option value="'Inter', sans-serif">Inter (Modern)</option>
                                <option value="'Roboto', sans-serif">Roboto</option>
                                <option value="'Playfair Display', serif">Serif (Elegant)</option>
                                <option value="'JetBrains Mono', monospace">Monospace</option>
                              </select>
                            </div>
                          </div>

                          <div className="form-group">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <label>Size ({watermarkTransform.size}%)</label>
                              <label style={{ fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={watermarkTransform.autoSize}
                                  onChange={(e) => setWatermarkTransform(prev => ({ ...prev, autoSize: e.target.checked }))}
                                /> Auto-fit
                              </label>
                            </div>
                            <input
                              type="range" min="1" max="100"
                              value={watermarkTransform.size}
                              disabled={watermarkTransform.autoSize}
                              onChange={(e) => setWatermarkTransform(prev => ({ ...prev, size: parseInt(e.target.value) }))}
                            />
                          </div>

                          <div className="form-group">
                            <label>X Position ({watermarkTransform.x}%)</label>
                            <input
                              type="range" min="0" max="100"
                              value={watermarkTransform.x}
                              onChange={(e) => setWatermarkTransform(prev => ({ ...prev, x: parseInt(e.target.value) }))}
                            />
                          </div>
                          <div className="form-group">
                            <label>Y Position ({watermarkTransform.y}%)</label>
                            <input
                              type="range" min="0" max="100"
                              value={watermarkTransform.y}
                              onChange={(e) => setWatermarkTransform(prev => ({ ...prev, y: parseInt(e.target.value) }))}
                            />
                          </div>
                          <div className="form-group">
                            <label>Opacity ({Math.round(watermarkTransform.opacity * 100)}%)</label>
                            <input
                              type="range" min="0" max="100"
                              value={watermarkTransform.opacity * 100}
                              onChange={(e) => setWatermarkTransform(prev => ({ ...prev, opacity: parseInt(e.target.value) / 100 }))}
                            />
                          </div>
                          <div className="form-group">
                            <label>Rotation ({watermarkTransform.rotation}°)</label>
                            <input
                              type="range" min="-180" max="180"
                              value={watermarkTransform.rotation}
                              onChange={(e) => setWatermarkTransform(prev => ({ ...prev, rotation: parseInt(e.target.value) }))}
                            />
                          </div>
                        </>
                      )}
                    </div>

                    <button
                      className="btn-primary"
                      onClick={handlePlaceLogo}
                      disabled={loading}
                      style={{ marginTop: '1rem', width: '100%' }}
                    >
                      {loading ? <div className="loader" /> : <><CheckCircle size={18} /> Process High-Res</>}
                    </button>
                  </>
                )}

                {placerDownloadUrl && (
                  <div style={{ marginTop: '1rem' }}>
                    <button
                      onClick={(e) => handleDownload(e, placerDownloadUrl)}
                      className="btn-primary"
                      style={{ background: '#10b981', border: 'none' }}
                    >
                      <Download size={18} /> Download Result
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
