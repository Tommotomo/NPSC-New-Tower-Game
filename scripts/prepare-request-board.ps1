param(
  [Parameter(Mandatory=$true)][string]$BoardSheet,
  [Parameter(Mandatory=$true)][string]$NoteSheet,
  [string]$OutputDirectory = (Join-Path $PSScriptRoot '../dist/assets/yard/request-board')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$drawingReferences = @('System.Drawing.Common','System.Drawing.Primitives')
foreach ($drawingDependency in @('System.Private.Windows.GdiPlus','System.Private.Windows.Core')) {
  if (Test-Path -LiteralPath (Join-Path $PSHOME ($drawingDependency+'.dll'))) { $drawingReferences += $drawingDependency }
}
Add-Type -ReferencedAssemblies $drawingReferences -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
public static class RequestBoardSprites {
  public static Size Export(Bitmap source, Rectangle bounds, string output, int width, int height) {
    using (var cut = source.Clone(bounds, PixelFormat.Format32bppArgb)) {
      int minX=cut.Width, minY=cut.Height, maxX=-1, maxY=-1;
      for (int y=0; y<cut.Height; y++) for (int x=0; x<cut.Width; x++) {
        var c=cut.GetPixel(x,y);
        // Both source sheets use magenta, including the purple cast shadows.
        bool key=c.R>c.G+45 && c.B>c.G+45 && c.R>65 && c.B>65;
        if (key || c.A==0) { cut.SetPixel(x,y,Color.Transparent); continue; }
        minX=Math.Min(minX,x); minY=Math.Min(minY,y);
        maxX=Math.Max(maxX,x); maxY=Math.Max(maxY,y);
      }
      if (maxX<0) throw new InvalidOperationException("Empty source region: "+output);
      var visible=new Rectangle(minX,minY,maxX-minX+1,maxY-minY+1);
      if (height==0) height=(int)Math.Round((double)visible.Height*width/visible.Width);
      using (var sprite=new Bitmap(width,height,PixelFormat.Format32bppArgb)) {
        using (var g=Graphics.FromImage(sprite)) {
          g.Clear(Color.Transparent);
          g.CompositingMode=CompositingMode.SourceCopy;
          g.InterpolationMode=InterpolationMode.NearestNeighbor;
          g.PixelOffsetMode=PixelOffsetMode.Half;
          g.SmoothingMode=SmoothingMode.None;
          g.DrawImage(cut,new Rectangle(0,0,width,height),visible,GraphicsUnit.Pixel);
        }
        sprite.Save(output,ImageFormat.Png);
      }
      return new Size(width,height);
    }
  }
}
'@
New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$boardSource = [System.Drawing.Bitmap]::new((Resolve-Path -LiteralPath $BoardSheet).Path)
$noteSource = [System.Drawing.Bitmap]::new((Resolve-Path -LiteralPath $NoteSheet).Path)
# Cut directly from the supplied full-resolution art. Every output is rendered at
# its native CSS size; never enlarge the former 196x78 / 26x36 intermediate files.
$regions = @(
  @('board',       0, 100,100,1665,733, 588,214),
  @('paper-lined', 1,1215, 65, 345,405, 112,0),
  @('paper-floral',1,1590, 65, 335,405, 112,0),
  @('paper-sticky',1,1970,130, 280,275, 102,0),
  @('paper-postcard',1,1220,490,370,315,124,0),
  @('paper-torn',  1,1610,492,300,310, 110,0),
  @('paper-folded',1,1940,450,345,370, 116,0),
  @('book', 1, 60,1035,555,390, 48,0),
  @('leaf', 1,1240,870,150,155, 26,0),
  @('cup',  1,1397,870,160,156, 30,0),
  @('bird', 1,1570,870,170,155, 32,0),
  @('star', 1,1745,870,151,155, 24,0),
  @('paw',  1,1235,1035,158,151,28,0),
  @('clover',1,1410,1035,140,152,26,0),
  @('moon', 1,1570,1040,155,155,28,0),
  @('ribbon',1,1740,1035,160,155,28,0)
)
try {
  $manifest = [ordered]@{}
  foreach ($region in $regions) {
    $source = if ($region[1] -eq 0) { $boardSource } else { $noteSource }
    $rect = [System.Drawing.Rectangle]::new($region[2],$region[3],$region[4],$region[5])
    $size = [RequestBoardSprites]::Export($source,$rect,(Join-Path $OutputDirectory ($region[0]+'.png')),$region[6],$region[7])
    $manifest[$region[0]] = @{width=$size.Width; height=$size.Height}
  }
  $manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $OutputDirectory 'sizes.json') -Encoding utf8
  $manifest | ConvertTo-Json -Compress
} finally { $boardSource.Dispose(); $noteSource.Dispose() }
