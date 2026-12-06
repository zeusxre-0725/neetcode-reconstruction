import { readFileSync } from 'node:fs';
import ts from 'typescript';
const files=ts.sys.readDirectory('.', ['.ts','.tsx'], ['node_modules','.next','public'], ['app/**/*','components/**/*','lib/**/*','dev/fixtures/**/*']);
let issues=0;
for(const file of files){
  const tree=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
  function visit(node){
    let message;
    if(node.kind===ts.SyntaxKind.AnyKeyword)message='Declare a concrete type or validate unknown input.';
    if(ts.isJsxAttribute(node)&&node.name.getText(tree)==='dangerouslySetInnerHTML')message='Render escaped text or sanitized Markdown.';
    if(ts.isCallExpression(node)&&node.expression.getText(tree)==='eval')message='Avoid dynamic evaluation.';
    if(message){const {line}=tree.getLineAndCharacterOfPosition(node.getStart(tree));console.error(file+':'+(line+1)+' '+message);issues++;}
    ts.forEachChild(node,visit);
  }
  visit(tree);
}
console.log(files.length+' TypeScript files checked, '+issues+' lint findings.');
process.exitCode=issues?1:0;
