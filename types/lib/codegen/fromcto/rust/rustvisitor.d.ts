export = RustVisitor;
/**
 * Convert the contents of a ModelManager to Rust code.
 * All generated modules are referenced from the 'lib' package
 * with all generated modules in the same file system folder.
 *
 * @private
 * @class
 * @memberof module:concerto-codegen
 */
declare class RustVisitor {
    /**
     * Convert a string to a valid Rust identifier name in snake_case
     * @param {String} input - the input string to convert
     * @return {String} - a valid Rust identifier in snake_case
     * @private
     */
    private toValidRustName;
    /**
     * Convert a string to snake_case with proper handling of acronyms and consecutive uppercase letters
     * @param {String} input - the input string
     * @return {String} - the snake_case version
     * @private
     */
    private toSnakeCase;
    /**
     * Visitor design pattern
     * @param {Object} thing - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @public
     */
    public visit(thing: any, parameters: any): any;
    /**
     * Visitor design pattern
     * @param {ModelManager} modelManager - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitModelManager;
    /**
     * Visitor design pattern
     * @param {ModelFile} modelFile - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitModelFile;
    /**
     * Visitor design pattern
     * @param {ClassDeclaration} classDeclaration - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitClassDeclaration;
    /**
     * Visitor design pattern
     * @param {Field} field - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitField;
    /**
     * @param {String} type - the type to be wrapped as option
     * @return {String} - the wrapped type
     * @private
     */
    private wrapAsOption;
    /**
     * Visitor design pattern
     * @param {EnumDeclaration} enumDeclaration - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitEnumDeclaration;
    /**
     * Visitor design pattern
     * @param {EnumValueDeclaration} enumValueDeclaration - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitEnumValueDeclaration;
    /**
     * Visitor design pattern
     * @param {MapDeclaration} mapDeclaration - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitMapDeclaration;
    /**
     * Resolves the Rust type of a map key or value, unwrapping scalars
     * to their underlying primitive since scalars are not emitted.
     * @param {MapDeclaration} mapDeclaration - the owning map declaration
     * @param {Object} entry - the map key or value type
     * @return {string} the corresponding type in Rust
     * @private
     */
    private toRustMapEntryType;
    /**
     * Lists the subclasses that become variants of a declaration's union enum.
     * Subclasses from other model files are left out because the enum is
     * written into the declaring file, which cannot reference them.
     * @param {Declaration} declaration - the declaration that may have a union
     * @return {Declaration[]} the subclasses that are union variants
     * @private
     */
    private unionSubclasses;
    /**
     * Determines whether a property is emitted as a `<Type>Union` enum.
     * Relationships never are: they are written as the plain named type.
     * @param {Property} property - the property to check
     * @param {boolean} [flatten] - the flattenSubclassesToUnion parameter
     * @return {boolean} true if the property type is a union enum
     * @private
     */
    private usesUnion;
    /**
     * Determines whether a non-array property refers back to its declaring
     * class, directly or through other classes, which makes the Rust struct
     * infinitely sized unless the property is boxed. Every traversed property
     * follows the same union rules as the generated field, because a union
     * enum holds a variant for each local subclass, and for the type itself
     * unless it is abstract. The walk is iterative so deep models cannot
     * exhaust the call stack.
     * @param {Property} property - the property to check
     * @param {boolean} [flatten] - the flattenSubclassesToUnion parameter
     * @param {ClassDeclaration} [emittingClass] - the class whose struct holds
     * the property; inherited properties are written into every subclass, so
     * this can differ from the property's declaring class
     * @return {boolean} true if the property type reaches the emitting class
     * @private
     */
    private isRecursive;
    /**
     * Visitor design pattern
     * @param {RelationshipDeclaration} relationshipDeclaration - the object being visited
     * @param {Object} parameters - the parameter
     * @return {Object} the result of visiting or null
     * @private
     */
    private visitRelationshipDeclaration;
    /**
     * Converts a Concerto type to a Rust type. Primitive types are converted
     * everything else is passed through unchanged after validation.
     * @param {string} type - the concerto type
     * @param {boolean} useUnion - whether to use a union type (append 'Union' suffix)
     * @return {string} the corresponding type in Rust
     * @private
     */
    private toRustType;
    /**
     * Visitor design pattern
     * @param {String} type - the data type type to be checked
     * @return {Boolean} the result as boolean
     * @private
     */
    private isDateField;
    /**
     * Visitor design pattern
     * @param {Object} parameters - the parameter
     * @private
     */
    private addUtilsModelFile;
    /**
     * Writes the description of a declaration or property as a Rust documentation comment.
     * @param {Object} thing - the declaration or property
     * @param {Object} parameters - the parameters
     * @param {number} indent - the indentation level
     * @private
     */
    private writeDescription;
}
