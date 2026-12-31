package shim;
import org.teavm.model.*; import org.teavm.model.emit.*; import org.teavm.vm.spi.*;
/** Adds JDK methods TeaVM's class library lacks: resource lookups find nothing, the rest throw. */
public class MissingMethods implements TeaVMPlugin, ClassHolderTransformer {
  public void install(TeaVMHost host) { host.add(this); }
  interface Body { void emit(ProgramEmitter pe); }
  static void add(ClassHolder c, ClassHierarchy h, String name, boolean st, Body b, ValueType... sig) {
    MethodDescriptor d = new MethodDescriptor(name, sig); if (c.getMethod(d) != null) return;
    MethodHolder m = new MethodHolder(d); m.setLevel(AccessLevel.PUBLIC); if (st) m.getModifiers().add(ElementModifier.STATIC);
    b.emit(ProgramEmitter.create(m, h)); c.addMethod(m);
  }
  static final Body THROW = pe -> pe.construct(UnsupportedOperationException.class).raise();
  static final Body NULL = pe -> pe.constantNull(Object.class).returnValue();
  static final Body EMPTY = pe -> pe.invoke(java.util.Collections.class, "emptyEnumeration", java.util.Enumeration.class).returnValue();
  public void transformClass(ClassHolder c, ClassHolderTransformerContext ctx) {
    ClassHierarchy h = ctx.getHierarchy();
    ValueType S = ValueType.object("java.lang.String"), E = ValueType.object("java.util.Enumeration");
    if (c.getName().equals("java.lang.ClassLoader")) {
      add(c, h, "getResource", false, NULL, S, ValueType.object("java.net.URL"));
      add(c, h, "getResources", false, EMPTY, S, E);
      add(c, h, "getSystemResources", true, EMPTY, S, E);
      add(c, h, "getSystemResource", true, NULL, S, ValueType.object("java.net.URL"));
      add(c, h, "loadClass", false, pe -> pe.invoke("shim.Loader", "load", ValueType.object("java.lang.Class"), pe.var(1, String.class)).returnValue(), S, ValueType.object("java.lang.Class"));
    }
    if (c.getName().equals("java.lang.Thread")) {
      add(c, h, "setContextClassLoader", false, pe -> pe.exit(), ValueType.object("java.lang.ClassLoader"), ValueType.VOID);
    }
    if (c.getName().equals("java.util.ArrayList")) {
      MethodDescriptor d = new MethodDescriptor("addAll", ValueType.object("java.util.Collection"), ValueType.BOOLEAN);
      MethodHolder old = c.getMethod(d);
      { if (old != null) c.removeMethod(old); MethodHolder m = new MethodHolder(d); m.setLevel(AccessLevel.PUBLIC);
        ProgramEmitter pe = ProgramEmitter.create(m, h);
        pe.invoke("shim.Lists", "addAll", ValueType.BOOLEAN, pe.var(0, ValueType.object("java.util.List")), pe.var(1, ValueType.object("java.util.Collection"))).returnValue();
        c.addMethod(m); }
    }
    if (c.getName().equals("java.lang.SecurityManager")) add(c, h, "checkPackageAccess", false, pe -> pe.exit(), S, ValueType.VOID);
    if (c.getName().equals("java.text.SimpleDateFormat")) add(c, h, "set2DigitYearStart", false, pe -> pe.exit(), ValueType.object("java.util.Date"), ValueType.VOID);
    if (c.getName().equals("java.net.Authenticator$RequestorType")) for (String f : new String[] {"SERVER", "PROXY"}) if (c.getField(f) == null) {
      FieldHolder fh = new FieldHolder(f); fh.setType(ValueType.object(c.getName())); fh.setLevel(AccessLevel.PUBLIC); fh.getModifiers().add(ElementModifier.STATIC); c.addField(fh); }
    if (c.getName().equals("java.awt.Color")) for (String f : new String[] {"BLACK","BLUE","CYAN","DARK_GRAY","GREEN","LIGHT_GRAY","MAGENTA","RED","WHITE","YELLOW","GRAY","ORANGE","PINK"}) if (c.getField(f) == null) {
      FieldHolder fh = new FieldHolder(f); fh.setType(ValueType.object("java.awt.Color")); fh.setLevel(AccessLevel.PUBLIC); fh.getModifiers().add(ElementModifier.STATIC); c.addField(fh); }
  }
}
