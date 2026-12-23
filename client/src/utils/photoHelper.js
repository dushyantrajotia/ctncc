/**
 * Gracefully handles image load errors for cadet photos.
 * Tries alternative extensions (.jpeg, .jpg, .png), reg_no filename, and prior year folders
 * before falling back to the default avatar/placeholder.
 *
 * @param {React.SyntheticEvent<HTMLImageElement>} e - Image error event
 * @param {string | (() => void)} [fallback='/default-avatar.svg'] - Fallback image URL or callback function
 */
export function handleCadetPhotoError(e, fallback = '/default-avatar.svg') {
  const img = e.currentTarget;
  const currentSrc = img.src || '';
  const regNo = img.dataset.regNo ? String(img.dataset.regNo).trim() : '';

  const extensions = ['.jpeg', '.jpg', '.png'];
  const match = currentSrc.match(/\.(jpeg|jpg|png)(\?.*)?$/i);

  if (match) {
    const extFound = '.' + match[1].toLowerCase();
    let tried = [];
    try {
      tried = img.dataset.triedExts ? JSON.parse(img.dataset.triedExts) : [extFound];
    } catch {
      tried = [extFound];
    }

    const nextExt = extensions.find((ext) => !tried.includes(ext));
    if (nextExt) {
      tried.push(nextExt);
      img.dataset.triedExts = JSON.stringify(tried);
      img.src = currentSrc.replace(/\.(jpeg|jpg|png)(\?.*)?$/i, nextExt + (match[2] || ''));
      return;
    }

    // If all extensions for the current filename failed, and regNo is different from filename:
    if (regNo && !img.dataset.triedRegNo) {
      const urlParts = currentSrc.split('/');
      const lastSegment = urlParts[urlParts.length - 1] || '';
      const baseFilename = lastSegment.split('.')[0];
      if (baseFilename !== regNo) {
        img.dataset.triedRegNo = 'true';
        img.dataset.triedExts = JSON.stringify(['.jpeg']);
        urlParts[urlParts.length - 1] = `${regNo}.jpeg`;
        img.src = urlParts.join('/');
        return;
      }
    }

    // Try prior NCC year folders (3rd -> 2nd -> 1st) in case cadet was promoted without moving photo file
    const folderMatch = currentSrc.match(/\/photos\/(1st|2nd|3rd)\/([^/?#]+)(\?.*)?$/i);
    if (folderMatch) {
      const currentFolder = folderMatch[1].toLowerCase();
      let triedFolders = [];
      try {
        triedFolders = img.dataset.triedFolders ? JSON.parse(img.dataset.triedFolders) : [currentFolder];
      } catch {
        triedFolders = [currentFolder];
      }

      const fallbackFolders = ['2nd', '1st', '3rd'].filter((f) => !triedFolders.includes(f));
      if (fallbackFolders.length > 0) {
        const nextFolder = fallbackFolders[0];
        triedFolders.push(nextFolder);
        img.dataset.triedFolders = JSON.stringify(triedFolders);
        img.dataset.triedExts = JSON.stringify(['.jpeg']);
        const fileBase = (regNo || folderMatch[2].split('.')[0]);
        img.src = currentSrc.replace(/\/photos\/(1st|2nd|3rd)\/[^?#]+/i, `/photos/${nextFolder}/${encodeURIComponent(fileBase)}.jpeg`);
        return;
      }
    }
  }

  // All attempts failed, trigger fallback
  if (typeof fallback === 'function') {
    fallback();
  } else if (typeof fallback === 'string') {
    img.src = fallback;
  } else {
    img.src = '/default-avatar.svg';
  }
}
