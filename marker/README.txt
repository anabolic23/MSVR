Place your trained marker file here as `pattern-marker.patt`.

How to generate one:

1. Open the AR.js Marker Training tool in a desktop browser:
   https://jeromeetienne.github.io/AR.js/three.js/examples/marker-training/examples/generator.html

2. Click "UPLOAD" and pick any image with a clear high-contrast pattern
   (a logo, a symbol, anything not too symmetric works best).
   The tool centres the image inside a black square border.

3. Click "DOWNLOAD MARKER" — that saves a printable PNG of the marker.
   Click "DOWNLOAD pattern file" — that saves the `.patt` file.

4. Rename the `.patt` file to `pattern-marker.patt` and put it here:
   ControlTask/marker/pattern-marker.patt

5. Print the marker PNG on plain A4 paper. Keep it flat — fold or curl
   destroys the pattern detection.

6. Glue or tape the printout onto the real object that you want to
   augment.

7. Serve the project locally (HTTPS or http://localhost only — webcam
   access does not work over file://) and open the page on your phone:
       python -m http.server 8000
   then open  http://<your-pc-ip>:8000  on the phone (PC and phone on
   the same Wi-Fi). Allow camera, point at the printed marker.
