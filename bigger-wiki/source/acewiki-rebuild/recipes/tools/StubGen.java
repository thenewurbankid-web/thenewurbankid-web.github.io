import java.io.*; import java.nio.file.*; import java.util.*; import org.objectweb.asm.*;
/** StubGen OUTDIR class/Name... : copy each JDK class's declarations, every method body becomes `throw new UnsupportedOperationException()`. */
public class StubGen {
  public static void main(String[] a) throws Exception {
    Path out = Paths.get(a[0]);
    for (int i = 1; i < a.length; i++) {
      String n = a[i].replace('.', '/');
      ClassReader cr = new ClassReader(ClassLoader.getSystemResourceAsStream(n + ".class") != null ? ClassLoader.getSystemResourceAsStream(n + ".class") : new FileInputStream("/dev/null"));
      ClassWriter cw = new ClassWriter(ClassWriter.COMPUTE_MAXS);
      cr.accept(new ClassVisitor(Opcodes.ASM9, cw) {
        public void visit(int v, int acc, String name, String sig, String sup, String[] itf) { super.visit(Opcodes.V1_8, acc, name, null, sup, itf); }
        public void visitNestHost(String h) {} public void visitNestMember(String m) {} public void visitPermittedSubclass(String p) {}
        public void visitInnerClass(String n, String o, String i, int acc) {} public void visitOuterClass(String o, String n, String d) {}
        public AnnotationVisitor visitAnnotation(String d, boolean v) { return null; } public void visitSource(String s, String d) {}
        public RecordComponentVisitor visitRecordComponent(String n, String d, String s) { return null; }
        public FieldVisitor visitField(int acc, String name, String desc, String sig, Object val) {
          if ((acc & Opcodes.ACC_PRIVATE) != 0) return null; return super.visitField(acc, name, desc, null, val); }
        public MethodVisitor visitMethod(int acc, String name, String desc, String sig, String[] ex) {
          if ((acc & Opcodes.ACC_PRIVATE) != 0 || name.equals("<clinit>")) return null;
          MethodVisitor mv = super.visitMethod(acc & ~Opcodes.ACC_NATIVE, name, desc, null, null);
          if ((acc & Opcodes.ACC_ABSTRACT) != 0) { mv.visitEnd(); return null; }
          mv.visitCode(); mv.visitTypeInsn(Opcodes.NEW, "java/lang/UnsupportedOperationException"); mv.visitInsn(Opcodes.DUP);
          mv.visitLdcInsn("not in page: " + n + "." + name);
          mv.visitMethodInsn(Opcodes.INVOKESPECIAL, "java/lang/UnsupportedOperationException", "<init>", "(Ljava/lang/String;)V", false);
          mv.visitInsn(Opcodes.ATHROW); mv.visitMaxs(0, 0); mv.visitEnd(); return null;
        }
      }, ClassReader.SKIP_CODE | ClassReader.SKIP_DEBUG);
      Path p = out.resolve(n + ".class"); Files.createDirectories(p.getParent()); Files.write(p, cw.toByteArray());
    }
  }
}
