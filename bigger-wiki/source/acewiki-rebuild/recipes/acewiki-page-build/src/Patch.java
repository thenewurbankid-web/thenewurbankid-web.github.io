// block: AceWiki in the page
// Build tool, not part of the page: rewrites calls in HermiT jar classes before TeaVM links them.
// Calls a page can't make (waiting on a thread, opening a URL or a connection) are pointed at the stand-ins in hermitpage.NoWait.
import org.objectweb.asm.*;
import java.nio.file.*;
/** Rewrites two calls in two HermiT classes for the page build: Object.wait() in the debugger console, URL.openStream() in Datatypes. */
public class Patch {
  // patches each class file named on the command line in place and prints how many calls it swapped
  public static void main(String[] a) throws Exception {
    for (String f : a) {
      byte[] in = Files.readAllBytes(Paths.get(f));
      ClassReader r = new ClassReader(in); ClassWriter w = new ClassWriter(r, 0);
      final int[] n = {0};
      r.accept(new ClassVisitor(Opcodes.ASM9, w) {
        // wraps each method so its calls pass through the swap below
        public MethodVisitor visitMethod(int acc, String name, String desc, String sig, String[] ex) {
          return new MethodVisitor(Opcodes.ASM9, super.visitMethod(acc, name, desc, sig, ex)) {
            // swaps a wait or network call for its NoWait stand-in, and keeps every other call as it is
            public void visitMethodInsn(int op, String owner, String mname, String mdesc, boolean itf) {
              if (owner.equals("java/lang/Object") && mname.equals("wait") && mdesc.equals("()V")) { n[0]++; super.visitMethodInsn(Opcodes.INVOKESTATIC, "hermitpage/NoWait", "noWait", "(Ljava/lang/Object;)V", false); }
              else if (owner.equals("java/net/URL") && mname.equals("openConnection")) { n[0]++; super.visitMethodInsn(Opcodes.INVOKESTATIC, "hermitpage/NoWait", "openConnection", "(Ljava/net/URL;" + mdesc.substring(1), false); }
              else if (owner.equals("java/net/URL") && mname.equals("openStream")) { n[0]++; super.visitMethodInsn(Opcodes.INVOKESTATIC, "hermitpage/NoWait", "openStream", "(Ljava/net/URL;)Ljava/io/InputStream;", false); }
              else if (mname.equals("getInputStream") && mdesc.equals("()Ljava/io/InputStream;") && (owner.equals("java/net/URLConnection") || owner.equals("java/net/HttpURLConnection"))) { n[0]++; super.visitMethodInsn(Opcodes.INVOKESTATIC, "hermitpage/NoWait", "inputStream", "(Ljava/net/URLConnection;)Ljava/io/InputStream;", false); }
              else super.visitMethodInsn(op, owner, mname, mdesc, itf);
            }
          };
        }
      }, 0);
      Files.write(Paths.get(f), w.toByteArray()); System.out.println(f + ": " + n[0] + " calls swapped");
    }
  }
}
