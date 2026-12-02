// Decompila le funzioni che contengono gli indirizzi passati come argomenti.
// Argomenti: <file_output> <addr1> <addr2> ...   (un argomento "str:TESTO" decompila chi referenzia la stringa)
import ghidra.app.script.GhidraScript;
import ghidra.app.decompiler.*;
import ghidra.program.model.listing.*;
import ghidra.program.model.address.*;
import ghidra.program.model.symbol.*;
import java.io.*;
import java.util.*;

public class DecompAt extends GhidraScript {
    public void run() throws Exception {
        String[] args = getScriptArgs();
        PrintWriter out = new PrintWriter(new FileWriter(args[0]));
        DecompInterface di = new DecompInterface();
        di.openProgram(currentProgram);
        Set<Function> done = new LinkedHashSet<>();
        List<Address> targets = new ArrayList<>();
        for (int i = 1; i < args.length; i++) {
            String a = args[i];
            if (a.startsWith("str:")) {
                String needle = a.substring(4);
                DataIterator it = currentProgram.getListing().getDefinedData(true);
                while (it.hasNext()) {
                    Data d = it.next();
                    Object v = d.getValue();
                    if (v instanceof String && ((String) v).equals(needle)) {
                        for (Reference r : getReferencesTo(d.getAddress())) targets.add(r.getFromAddress());
                        out.println("// string '" + needle + "' @ " + d.getAddress());
                    }
                }
            } else if (a.startsWith("ref:")) {
                for (Reference r : getReferencesTo(toAddr(a.substring(4)))) { targets.add(r.getFromAddress()); out.println("// ref " + a + " from " + r.getFromAddress() + " " + r.getReferenceType()); }
            } else targets.add(toAddr(a));
        }
        for (Address t : targets) {
            Function f = getFunctionContaining(t);
            if (f == null) { out.println("// no function at " + t); continue; }
            if (!done.add(f)) continue;
            DecompileResults res = di.decompileFunction(f, 120, monitor);
            out.println("// ================= " + f.getName() + " @ " + f.getEntryPoint() + " (ref " + t + ")");
            out.println(res.decompileCompleted() ? res.getDecompiledFunction().getC() : "// decompile failed");
        }
        out.close();
    }
}
