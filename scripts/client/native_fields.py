"""Read fields only when getter reader/type contracts agree; preserve gaps."""
import math
from .formats import FormatError


class NativeFields:
    def __init__(self, graph, schema, readers, enums=()):
        self.graph,self.schema,self.readers=graph,schema,readers
        self.enums=set(enums)

    def matches(self,reader,kind):
        expected=self.readers.get(kind,())
        return reader in expected if isinstance(expected,(tuple,list)) else reader==expected

    def object(self,pointer,kind,ancestors=()):
        if pointer==0:return None
        key=(pointer,kind)
        if key in ancestors or len(ancestors)>=12:
            return {'sourcePointer':pointer,'sourceType':kind,'unresolved':'cycle-or-depth-limit'}
        result={'sourcePointer':pointer,'sourceType':kind,'fields':{},'issues':[]}
        if kind not in self.schema:
            result['issues'].append({'code':'missing-type-schema'});return result
        for name,field in self.schema[kind].items():
            try:
                if field.get('derived',{}).get('operation')=='last-curve-key-time':
                    source=self.schema[kind][field['derived']['arrayField']]
                    if source['type'] not in ('ConfigArray<MyCurveKeyframe>','ConfigArray<ConfigKeyframe>'):raise FormatError('curve-key-type-mismatch')
                    keys=self.field(pointer+source['offset'],source,ancestors+(key,))
                    empty=0.0 if source['type']=='ConfigArray<ConfigKeyframe>' else {'_serializedValue':'0','fractionalBits':16}
                    result['fields'][name]=keys[-1]['time'] if keys else empty
                    continue
                if 'offset' not in field:raise FormatError('getter-offset-unresolved')
                if field['offset']<0:raise FormatError('negative-field-offset')
                result['fields'][name]=self.field(pointer+field['offset'],field,ancestors+(key,))
            except (ValueError,KeyError) as error:
                result['issues'].append({'field':name,'type':field['type'],'code':str(error)})
        return result

    def field(self,address,field,ancestors):
        kind=field['type'];reader=field.get('readerRva');g=self.graph
        if field.get('inlineConfig') is True:
            if kind not in self.schema:
                raise FormatError('inline-config-type-unresolved')
            return self.object(address,kind,ancestors)
        primitive={'int':'<i','uint':'<I','bool':'<B','float':'<f','long':'<q','VString':'<I'}
        if kind in primitive:
            if not self.matches(reader,kind):raise FormatError('reader-type-mismatch')
            value=g.read(address,primitive[kind])[0]
            if kind=='VString':return {'vStringId':value,'value':g.strings.get(value)}
            if kind=='bool':
                if value not in (0,1):raise FormatError('invalid-bool')
                return bool(value)
            if kind=='float' and not math.isfinite(value):raise FormatError('non-finite-float')
            return str(value) if kind=='long' else value
        if kind=='MyFloat':
            if not self.matches(reader,'MyFloat'):raise FormatError('fixed-point-reader-mismatch')
            return {'_serializedValue':str(g.read(address,'<q')[0]),'fractionalBits':16}
        if kind=='MyVector3':
            if not self.matches(reader,'MyVector3'):raise FormatError('fixed-point-vector-reader-mismatch')
            return {axis:{'_serializedValue':str(value),'fractionalBits':16}
                    for axis,value in zip(('x','y','z'),g.read(address,'<3q'))}
        if kind=='UObjectId':
            if not self.matches(reader,'UObjectId'):raise FormatError('object-identity-reader-mismatch')
            local,path=g.read(address,'<qI')
            return {'localId':str(local),'assetPathId':path,'assetPath':g.strings.get(path),'null':local==0 and path==0}
        if kind=='Vector3':
            if not self.matches(reader,'Vector3'):raise FormatError('vector-reader-mismatch')
            values=g.read(address,'<3f')
            if not all(math.isfinite(v) for v in values):raise FormatError('non-finite-vector')
            return dict(zip(('x','y','z'),values))
        if kind in self.enums:
            if self.matches(reader,'int'):
                return {'enumType':kind,'rawValue':g.read(address,'<i')[0]}
            if kind in self.readers.get('Int64EnumTypes',()) and self.matches(reader,'long'):
                return {'enumType':kind,'rawValue':str(g.read(address,'<q')[0])}
            raise FormatError('enum-reader-mismatch')
        if kind.startswith('ConfigArray<'):
            if not self.matches(reader,'array'):raise FormatError('array-reader-mismatch')
            pointer=g.read(address,'<I')[0];inner=kind[12:-1]
            if pointer==0 or g.read(pointer,'<I')[0]==0:return []
            if inner in ('int','float','long','VString'):
                return [{'vStringId':v[0],'value':g.strings.get(v[0])} if inner=='VString' else str(v[0]) if inner=='long' else v[0]
                        for v in g.array(pointer,primitive[inner])]
            if inner in self.enums and inner in self.readers.get('Int32EnumArrayTypes',()):
                return [{'enumType':inner,'rawValue':row[0]} for row in g.array(pointer,'<i')]
            if inner=='UObjectId':
                return [{'localId':str(l),'assetPathId':p,'assetPath':g.strings.get(p),'null':l==0 and p==0} for l,p in g.array(pointer,'<qI')]
            if inner=='Vector3Int' and self.readers.get('Vector3IntSize')==12:
                return [dict(zip(('x','y','z'),row)) for row in g.array(pointer,'<3i')]
            if inner=='MyFloat' and self.readers.get('MyFloatSize')==8 and self.readers.get('MyFloatFractionalBits')==16:
                return [{'_serializedValue':str(value),'fractionalBits':16} for (value,) in g.array(pointer,'<q')]
            if inner=='MyVector3' and self.readers.get('MyVector3Size')==24:
                return [{axis:{'_serializedValue':str(value),'fractionalBits':16} for axis,value in zip(('x','y','z'),row)}
                        for row in g.array(pointer,'<3q')]
            if inner=='MyCurveKeyframe' and self.readers.get('MyCurveKeyframeSize')==32:
                return [{name:{'_serializedValue':str(v),'fractionalBits':16}
                         for name,v in zip(('time','value','inSlope','outSlope'),row)}
                          for row in g.array(pointer,'<4q')]
            if inner=='ConfigKeyframe' and self.readers.get('ConfigKeyframeSize')==32:
                rows=g.array(pointer,'<4f2i2f')
                if any(not math.isfinite(v) for row in rows for i,v in enumerate(row) if i not in (4,5)):
                    raise FormatError('non-finite-animation-keyframe')
                return [dict(zip(('time','value','inTangent','outTangent','tangentMode','weightedMode','inWeight','outWeight'),row)) for row in rows]
            if inner in self.schema:
                return [self.object(v[0],inner,ancestors) for v in g.array(pointer,'<I')]
            raise FormatError('array-element-type-unresolved')
        if kind in self.schema:
            if not self.matches(reader,'pointer'):raise FormatError('object-reader-mismatch')
            return self.object(g.read(address,'<I')[0],kind,ancestors)
        raise FormatError('field-type-unresolved')
