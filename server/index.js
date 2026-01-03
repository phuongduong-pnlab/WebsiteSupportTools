const express = require('express');
const cors = require('cors');
const multer = require('multer');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs-extra');
const archiver = require('archiver');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const ffprobePath = require('ffprobe-static').path;

ffmpeg.setFfmpegPath(ffmpegPath);
ffmpeg.setFfprobePath(ffprobePath);

const { parse } = require('csv-parse/sync');

const app = express();
const port = 3001;

app.use(cors({
  exposedHeaders: ['Content-Disposition']
}));
app.use(express.json());

// Setup storage directories
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const OUTPUT_DIR = path.join(__dirname, 'output');

fs.ensureDirSync(UPLOADS_DIR);
fs.ensureDirSync(OUTPUT_DIR);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${file.originalname}`);
  }
});

const upload = multer({ storage });

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

// 1. Logo Converter
app.post('/api/convert-logo', upload.single('logo'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No logo file uploaded' });
    }

    const inputPath = req.file.path;
    const timestamp = Date.now();
    const resultDir = path.join(OUTPUT_DIR, `logos-${timestamp}`);
    await fs.ensureDir(resultDir);

    const sizes = [
      { name: 'favicon-16x16.png', size: 16 },
      { name: 'favicon-32x32.png', size: 32 },
      { name: 'apple-touch-icon.png', size: 180 },
      { name: 'android-chrome-192x192.png', size: 192 },
      { name: 'android-chrome-512x512.png', size: 512 },
      { name: 'mstile-150x150.png', size: 150 },
      { name: 'favicon.ico', size: 32 },
    ];

    for (const s of sizes) {
      await sharp(inputPath)
        .resize(s.size, s.size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .toFile(path.join(resultDir, s.name));
    }

    // Handle wide/square versions if needed (e.g. for meta)
    await sharp(inputPath)
      .resize(1200, 630, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .toFile(path.join(resultDir, 'og-image.png'));

    // Create zip
    const zipName = `logos-${timestamp}.zip`;
    const zipPath = path.join(OUTPUT_DIR, zipName);
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    const archivePromise = new Promise((resolve, reject) => {
      output.on('close', resolve);
      archive.on('error', reject);
    });

    archive.pipe(output);
    archive.directory(resultDir, false);
    await archive.finalize();
    await archivePromise;

    res.json({ downloadUrl: `/api/download/${zipName}` });

    // Cleanup input and temp results
    await fs.remove(inputPath);
    await fs.remove(resultDir);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

// 2. WebP Batch Converter
app.post('/api/convert-webp', async (req, res) => {
  const { folderPath } = req.body;
  if (!folderPath || !fs.existsSync(folderPath)) {
    return res.status(400).json({ error: 'Invalid folder path' });
  }

  try {
    const files = await fs.readdir(folderPath);
    const imageFiles = files.filter(f => /\.(png|jpe?g|tiff|gif)$/i.test(f));
    
    const results = [];
    for (const file of imageFiles) {
      const inputPath = path.join(folderPath, file);
      const outputPath = path.join(folderPath, `${path.parse(file).name}.webp`);
      
      await sharp(inputPath).webp().toFile(outputPath);
      results.push({ original: file, converted: `${path.parse(file).name}.webp` });
    }

    res.json({ success: true, count: results.length, details: results });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 3. CSV File Renamer
app.post('/api/rename-files', upload.single('csv'), async (req, res) => {
  const { folderPath, mappingConfig } = req.body; // mappingConfig: { fileNameCol: 'SKU', outputFormat: '{SKU}-{Name}' }
  
  if (!req.file || !folderPath || !fs.existsSync(folderPath)) {
    return res.status(400).json({ error: 'Missing CSV or invalid folder path' });
  }

  try {
    const csvContent = await fs.readFile(req.file.path, 'utf-8');
    const records = parse(csvContent, { columns: true, skip_empty_lines: true });
    
    const config = JSON.parse(mappingConfig);
    const filesInFolder = await fs.readdir(folderPath);
    
    let renamedCount = 0;
    const renamaingResults = [];

    for (const record of records) {
      const targetFileNamePart = record[config.fileNameCol];
      if (!targetFileNamePart) continue;

      // Find file that contains the targetFileNamePart (e.g. original filename starts with SKU)
      const matchingFile = filesInFolder.find(f => f.includes(targetFileNamePart));
      
      if (matchingFile) {
        const ext = path.extname(matchingFile);
        let newName = config.outputFormat;
        
        // Replace placeholders with CSV data
        Object.keys(record).forEach(key => {
          newName = newName.replace(new RegExp(`{${key}}`, 'g'), record[key]);
        });

        const oldPath = path.join(folderPath, matchingFile);
        const newPath = path.join(folderPath, `${newName}${ext}`);
        
        await fs.rename(oldPath, newPath);
        renamedCount++;
        renamaingResults.push({ from: matchingFile, to: `${newName}${ext}` });
      }
    }

    await fs.remove(req.file.path); // cleanup csv
    res.json({ success: true, count: renamedCount, details: renamaingResults });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. Video Converter
app.post('/api/convert-video', upload.single('video'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No video file uploaded' });
    }

    const inputPath = req.file.path;
    const timestamp = Date.now();
    const resultDir = path.join(OUTPUT_DIR, `video-${timestamp}`);
    await fs.ensureDir(resultDir);

    const baseName = path.parse(req.file.originalname).name;
    const mp4Path = path.join(resultDir, `${baseName}.mp4`);
    const webmPath = path.join(resultDir, `${baseName}.webm`);

    // Convert to MP4
    const convertToMp4 = () => new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .outputOptions([
          '-c:v libx264',
          '-profile:v main',
          '-level 3.1',
          '-pix_fmt yuv420p',
          '-c:a aac',
          '-b:a 128k',
          '-movflags +faststart',
          '-preset medium',
          '-crf 23'
        ])
        .toFormat('mp4')
        .on('end', resolve)
        .on('error', reject)
        .save(mp4Path);
    });

    // Convert to WebM
    const convertToWebm = () => new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .outputOptions([
          '-c:v libvpx-vp9',
          '-crf 30',
          '-b:v 0',
          '-c:a libopus'
        ])
        .toFormat('webm')
        .on('end', resolve)
        .on('error', reject)
        .save(webmPath);
    });

    // Run conversions
    await Promise.all([convertToMp4(), convertToWebm()]);

    // Create zip
    const zipName = `video-${timestamp}.zip`;
    const zipPath = path.join(OUTPUT_DIR, zipName);
    const output = fs.createWriteStream(zipPath);
    const archive = archiver('zip', { zlib: { level: 9 } });

    const archivePromise = new Promise((resolve, reject) => {
      output.on('close', resolve);
      archive.on('error', reject);
    });

    archive.pipe(output);
    archive.directory(resultDir, false);
    await archive.finalize();
    await archivePromise;

    res.json({ downloadUrl: `/api/download/${zipName}` });

    // Cleanup
    await fs.remove(inputPath);
    await fs.remove(resultDir);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

// 5. Product Logo Placer (High-res composition)
app.post('/api/place-logo', upload.fields([{ name: 'product', maxCount: 1 }, { name: 'logo', maxCount: 1 }]), async (req, res) => {
  try {
    const productFile = req.files['product']?.[0];
    const logoFile = req.files['logo']?.[0];
    const { 
      x, y, scale, showLogo,
      showWatermark, watermarkText, watermarkTransform 
    } = req.body;

    if (!productFile) {
      return res.status(400).json({ error: 'Missing product file' });
    }

    const productMetadata = await sharp(productFile.path).metadata();
    const composites = [];

    // 1. Process Logo
    if (showLogo === 'true' && logoFile) {
      const absX = Math.round((parseFloat(x) / 100) * productMetadata.width);
      const absY = Math.round((parseFloat(y) / 100) * productMetadata.height);
      const absWidth = Math.round((parseFloat(scale) / 100) * productMetadata.width);
      
      const resizedLogo = await sharp(logoFile.path)
        .resize({ width: absWidth })
        .toBuffer();
      
      composites.push({ input: resizedLogo, left: absX, top: absY });
    }

    // 2. Process Watermark
    if (showWatermark === 'true' && watermarkText) {
      const wm = JSON.parse(watermarkTransform);
      const absX = Math.round((parseFloat(wm.x) / 100) * productMetadata.width);
      const absY = Math.round((parseFloat(wm.y) / 100) * productMetadata.height);
      const fontSize = Math.round((parseFloat(wm.size) / 100) * productMetadata.width);
      
      const svg = `
        <svg width="${productMetadata.width}" height="${productMetadata.height}">
          <style>
            .text { 
              fill: ${wm.color || 'white'}; 
              fill-opacity: ${wm.opacity}; 
              font-size: ${fontSize}px; 
              font-family: ${wm.font.split(',')[0].replace(/'/g, '').trim() || 'sans-serif'};
              font-weight: bold;
            }
          </style>
          <text 
            x="${absX}" 
            y="${absY}" 
            class="text" 
            text-anchor="middle" 
            transform="rotate(${wm.rotation}, ${absX}, ${absY})"
          >${watermarkText}</text>
        </svg>
      `;
      composites.push({ input: Buffer.from(svg), top: 0, left: 0 });
    }

    const timestamp = Date.now();
    const resultName = `composed-${timestamp}.png`;
    const resultPath = path.join(OUTPUT_DIR, resultName);

    await sharp(productFile.path)
      .composite(composites)
      .toFile(resultPath);

    res.json({ downloadUrl: `/api/download/${resultName}` });

    // Cleanup inputs
    await fs.remove(productFile.path);
    if (logoFile) await fs.remove(logoFile.path);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message });
  }
});

// Download endpoint
app.get('/api/download/:filename', (req, res) => {
  const filename = req.params.filename;
  const filePath = path.join(OUTPUT_DIR, filename);
  
  if (fs.existsSync(filePath)) {
    res.download(filePath, filename, (err) => {
      if (err) {
        console.error('Download error:', err);
        if (!res.headersSent) {
          res.status(500).send('Could not download the file.');
        }
      }
    });
  } else {
    res.status(404).json({ error: 'File not found' });
  }
});

app.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});
